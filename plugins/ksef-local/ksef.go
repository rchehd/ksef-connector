package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"sync"
	"time"
)

var (
	referencePattern  = regexp.MustCompile(`^[A-Za-z0-9-]{36}$`)
	ksefNumberPattern = regexp.MustCompile(`^[1-9][0-9]{9}-[0-9]{8}-[0-9A-F]{6}-?[0-9A-F]{6}-[0-9A-F]{2}$`)
	errUnexpected     = errors.New("KSeF returned an unexpected response. No invoice data was returned.")
)

type ksefError struct {
	status     int
	message    string
	keyChanged bool
}

func (e *ksefError) Error() string { return e.message }

func hasHTTPStatus(err error, statuses ...int) bool {
	var api *ksefError
	if errors.As(err, &api) {
		for _, status := range statuses {
			if api.status == status {
				return true
			}
		}
	}
	return false
}

type sessionToken struct {
	Token      string    `json:"token"`
	ValidUntil time.Time `json:"validUntil"`
}

func (t sessionToken) valid() bool {
	return t.Token != "" && time.Until(t.ValidUntil) > 15*time.Second
}

type ksefClient struct {
	credentials credentials
	baseURL     string
	http        *http.Client
	mu          sync.Mutex
	access      sessionToken
	refresh     sessionToken
}

func newKsefClient(c credentials) *ksefClient {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.Proxy = nil
	transport.DisableCompression = true
	return &ksefClient{credentials: c, baseURL: environments[c.Environment], http: &http.Client{
		Transport:     transport,
		Timeout:       8 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
}

func (c *ksefClient) request(ctx context.Context, method, path, token, contentType, accept string, body []byte) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+path, bytes.NewReader(body))
	if err != nil {
		return nil, errUnexpected
	}
	req.Header.Set("Accept", accept)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	resp, err := c.http.Do(req)
	if err != nil {
		return nil, errors.New("Could not reach KSeF over HTTPS. Try again later.")
	}
	defer resp.Body.Close()
	const limit = 5 << 20
	data, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return nil, errors.New("Could not read the KSeF response. Try again later.")
	}
	if len(data) > limit {
		return nil, errors.New("The KSeF response exceeds the local size limit.")
	}
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		return data, nil
	}
	return nil, apiError(resp, data)
}

func apiError(resp *http.Response, data []byte) *ksefError {
	status := resp.StatusCode
	message := map[int]string{
		401: "KSeF did not accept the credentials for this request.",
		403: "KSeF denied access. Check the context and invoice read permission.",
		404: "KSeF did not find the requested record.",
		429: "KSeF rate limit reached. Try again later.",
	}[status]
	if message == "" {
		message = fmt.Sprintf("KSeF returned HTTP %d.", status)
	}
	if wait, err := strconv.Atoi(resp.Header.Get("Retry-After")); status == 429 && err == nil && wait > 0 && wait < 1000000 {
		message += fmt.Sprintf(" Retry after %d seconds.", wait)
	}
	type detail struct {
		ExceptionCode json.RawMessage `json:"exceptionCode"`
		Code          json.RawMessage `json:"code"`
	}
	var problem struct {
		Exception struct {
			Details []detail `json:"exceptionDetailList"`
		} `json:"exception"`
		Errors []detail `json:"errors"`
	}
	changed := false
	if json.Unmarshal(data, &problem) == nil {
		for _, item := range append(problem.Exception.Details, problem.Errors...) {
			if string(bytes.Trim(item.ExceptionCode, `"`)) == "21470" || string(bytes.Trim(item.Code, `"`)) == "21470" {
				changed = true
				break
			}
		}
	}
	return &ksefError{status, message, changed}
}

func (c *ksefClient) json(ctx context.Context, method, path, token string, body any, dest any) error {
	var data []byte
	kind := ""
	if body != nil {
		var err error
		data, err = json.Marshal(body)
		if err != nil {
			return errUnexpected
		}
		kind = "application/json"
	}
	response, err := c.request(ctx, method, path, token, kind, "application/json", data)
	if err != nil {
		return err
	}
	if json.Unmarshal(response, dest) != nil {
		return errUnexpected
	}
	return nil
}

type authInit struct {
	Reference string       `json:"referenceNumber"`
	AuthToken sessionToken `json:"authenticationToken"`
}

type authChallenge struct {
	Challenge string `json:"challenge"`
	Timestamp int64  `json:"timestampMs"`
}

func (c *ksefClient) getChallenge(ctx context.Context) (authChallenge, error) {
	var challenge authChallenge
	err := c.json(ctx, http.MethodPost, "auth/challenge", "", nil, &challenge)
	if err == nil && challenge.Challenge == "" {
		err = errUnexpected
	}
	return challenge, err
}

func (c *ksefClient) startTokenAuth(ctx context.Context) (authInit, error) {
	var init authInit
	var keys []struct {
		Certificate []byte    `json:"certificate"`
		Usage       []string  `json:"usage"`
		KeyID       string    `json:"publicKeyId"`
		From        time.Time `json:"validFrom"`
		To          time.Time `json:"validTo"`
	}
	if err := c.json(ctx, http.MethodGet, "security/public-key-certificates", "", nil, &keys); err != nil {
		return init, err
	}
	var publicKey *rsa.PublicKey
	var latest time.Time
	var keyID string
	now := time.Now()
	for _, entry := range keys {
		if now.Before(entry.From) || !now.Before(entry.To) || !entry.From.After(latest) {
			continue
		}
		for _, usage := range entry.Usage {
			if usage != "KsefTokenEncryption" {
				continue
			}
			cert, err := x509.ParseCertificate(entry.Certificate)
			if err != nil || now.Before(cert.NotBefore) || !now.Before(cert.NotAfter) {
				break
			}
			if key, ok := cert.PublicKey.(*rsa.PublicKey); ok {
				publicKey, keyID, latest = key, entry.KeyID, entry.From
			}
			break
		}
	}
	if publicKey == nil {
		return init, errors.New("KSeF did not publish a current RSA token encryption certificate.")
	}
	challenge, err := c.getChallenge(ctx)
	if err != nil {
		return init, err
	}
	if challenge.Timestamp <= 0 {
		return init, errUnexpected
	}
	plain := []byte(fmt.Sprintf("%s|%d", c.credentials.Token, challenge.Timestamp))
	enc, err := rsa.EncryptOAEP(sha256.New(), rand.Reader, publicKey, plain, nil)
	clear(plain)
	if err != nil {
		return init, errors.New("The token cannot be encrypted with the current KSeF certificate.")
	}
	body := map[string]any{
		"challenge":         challenge.Challenge,
		"contextIdentifier": map[string]string{"type": "Nip", "value": c.credentials.NIP},
		"encryptedToken":    base64.StdEncoding.EncodeToString(enc),
	}
	if keyID != "" {
		body["publicKeyId"] = keyID
	}
	err = c.json(ctx, http.MethodPost, "auth/ksef-token", "", body, &init)
	return init, err
}

func (c *ksefClient) startAuth(ctx context.Context) (authInit, error) {
	if c.credentials.Method != "certificate" {
		init, err := c.startTokenAuth(ctx)
		var api *ksefError
		if errors.As(err, &api) && api.keyChanged {
			return c.startTokenAuth(ctx)
		}
		return init, err
	}
	var init authInit
	challenge, err := c.getChallenge(ctx)
	if err != nil {
		return init, err
	}
	signed, err := signAuth(c.credentials, challenge.Challenge)
	if err != nil {
		return init, err
	}
	data, err := c.request(ctx, http.MethodPost, "auth/xades-signature", "", "application/xml", "application/json", signed)
	if err == nil && json.Unmarshal(data, &init) != nil {
		err = errUnexpected
	}
	return init, err
}

func (c *ksefClient) login(ctx context.Context) error {
	init, err := c.startAuth(ctx)
	if err != nil {
		return err
	}
	if !referencePattern.MatchString(init.Reference) || init.AuthToken.Token == "" {
		return errUnexpected
	}
	pollContext, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	for delay := 500 * time.Millisecond; ; delay = min(2*time.Second, delay*2) {
		var status struct {
			Status struct {
				Code int `json:"code"`
			} `json:"status"`
		}
		if err := c.json(pollContext, http.MethodGet, "auth/rev2/"+init.Reference, init.AuthToken.Token, nil, &status); err != nil {
			return err
		}
		if status.Status.Code == 200 {
			break
		}
		if status.Status.Code != 100 {
			return fmt.Errorf("KSeF authentication failed (status %d). Check the credentials and NIP.", status.Status.Code)
		}
		select {
		case <-time.After(delay):
		case <-pollContext.Done():
			return errors.New("KSeF authentication is still pending. Try again later.")
		}
	}
	var redeemed struct {
		Access  sessionToken `json:"accessToken"`
		Refresh sessionToken `json:"refreshToken"`
	}
	if err := c.json(ctx, http.MethodPost, "auth/token/redeem", init.AuthToken.Token, nil, &redeemed); err != nil {
		return err
	}
	if !redeemed.Access.valid() {
		return errUnexpected
	}
	c.access, c.refresh = redeemed.Access, redeemed.Refresh
	return nil
}

func (c *ksefClient) accessToken(ctx context.Context, rejected string) (string, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.access.valid() && c.access.Token != rejected {
		return c.access.Token, nil
	}
	if c.refresh.valid() {
		var refreshed struct {
			Access sessionToken `json:"accessToken"`
		}
		err := c.json(ctx, http.MethodPost, "auth/token/refresh", c.refresh.Token, nil, &refreshed)
		if err == nil && refreshed.Access.valid() {
			c.access = refreshed.Access
			return c.access.Token, nil
		}
		if err != nil && !hasHTTPStatus(err, 400, 401, 403) {
			return "", err
		}
	}
	if err := c.login(ctx); err != nil {
		return "", err
	}
	return c.access.Token, nil
}

func (c *ksefClient) invoiceRequest(ctx context.Context, method, path, contentType, accept string, body []byte) ([]byte, error) {
	access, err := c.accessToken(ctx, "")
	if err != nil {
		return nil, err
	}
	data, err := c.request(ctx, method, path, access, contentType, accept, body)
	if !hasHTTPStatus(err, 401) {
		return data, err
	}
	access, err = c.accessToken(ctx, access)
	if err != nil {
		return nil, err
	}
	return c.request(ctx, method, path, access, contentType, accept, body)
}
