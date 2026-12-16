package main

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	_ "embed"
	"encoding/base64"
	"errors"
	"fmt"
	"html"
	"io"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

//go:embed setup_wizard.html
var wizardHTML string

//go:embed vendor/bootstrap/bootstrap.min.css
var bootstrapCSS string

const wizardLifetime = 10 * time.Minute

type wizardManager struct {
	mu      sync.Mutex
	current *setupWizard
	verify  func(context.Context, credentials) (string, error)
}

type setupWizard struct {
	host    string
	token   string
	expires time.Time
	mu      sync.Mutex
	saved   string
	verify  func(context.Context, credentials) (string, error)
}

func (m *wizardManager) open() (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if w := m.current; w != nil && time.Now().Before(w.expires) {
		w.mu.Lock()
		active := w.saved == ""
		w.mu.Unlock()
		if active {
			return w.url(), nil
		}
	}
	var token [32]byte
	if _, err := rand.Read(token[:]); err != nil {
		return "", errors.New("Could not generate a secure setup link.")
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return "", errors.New("Could not start the local KSeF setup page.")
	}
	w := &setupWizard{
		host: listener.Addr().String(), token: base64.RawURLEncoding.EncodeToString(token[:]),
		expires: time.Now().Add(wizardLifetime), verify: m.verify,
	}
	server := &http.Server{
		Handler: w, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second,
		WriteTimeout: 90 * time.Second, IdleTimeout: 10 * time.Second, MaxHeaderBytes: 16 << 10,
	}
	go func() { _ = server.Serve(listener) }()
	time.AfterFunc(time.Until(w.expires), func() {
		ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
		defer cancel()
		_ = server.Shutdown(ctx)
	})
	m.current = w
	return w.url(), nil
}

func (w *setupWizard) url() string { return "http://" + w.host + "/" + w.token }

func (w *setupWizard) render(rw http.ResponseWriter, status int, stage, message string) {
	const csp = "default-src 'none'; style-src 'nonce-%s'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
	alertClass, formClass := "d-none", ""
	switch stage {
	case "error":
		alertClass = "alert-danger"
	case "saved":
		alertClass, formClass = "alert-success", "d-none"
	}
	rw.Header().Set("Content-Type", "text/html; charset=utf-8")
	rw.Header().Set("Content-Security-Policy", fmt.Sprintf(csp, w.token))
	rw.Header().Set("Cache-Control", "no-store")
	rw.Header().Set("Referrer-Policy", "no-referrer")
	rw.Header().Set("X-Content-Type-Options", "nosniff")
	rw.WriteHeader(status)
	page := strings.NewReplacer(
		"{{nonce}}", w.token, "{{bootstrap}}", bootstrapCSS, "{{alertClass}}", alertClass,
		"{{formClass}}", formClass, "{{message}}", html.EscapeString(message),
	).Replace(wizardHTML)
	_, _ = io.WriteString(rw, page)
}

func (w *setupWizard) ServeHTTP(rw http.ResponseWriter, req *http.Request) {
	if req.Host != w.host || time.Now().After(w.expires) || req.URL.RawQuery != "" ||
		subtle.ConstantTimeCompare([]byte(req.URL.EscapedPath()), []byte("/"+w.token)) != 1 {
		http.NotFound(rw, req)
		return
	}
	switch req.Method {
	case http.MethodGet:
		w.mu.Lock()
		saved := w.saved
		w.mu.Unlock()
		if saved != "" {
			w.render(rw, 200, "saved", saved)
			return
		}
		w.render(rw, 200, "", "")
	case http.MethodPost:
		w.submit(rw, req)
	default:
		rw.Header().Set("Allow", "GET, POST")
		http.Error(rw, "Method not allowed.", http.StatusMethodNotAllowed)
	}
}

func (w *setupWizard) submit(rw http.ResponseWriter, req *http.Request) {
	if req.Header.Get("Origin") != "http://"+w.host {
		http.Error(rw, "Open the form on this computer.", http.StatusForbidden)
		return
	}
	const maxBody = 64 << 10
	if req.ContentLength <= 0 || req.ContentLength > maxBody {
		http.Error(rw, "The setup form exceeds the size limit.", http.StatusRequestEntityTooLarge)
		return
	}
	req.Body = http.MaxBytesReader(rw, req.Body, maxBody)
	c, err := readWizardForm(req)
	if err != nil {
		w.render(rw, 422, "error", err.Error())
		return
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.saved != "" || time.Now().After(w.expires) {
		http.Error(rw, "Open a new setup link.", http.StatusGone)
		return
	}
	result, err := w.verify(req.Context(), c)
	if err != nil {
		w.render(rw, 422, "error", err.Error())
		return
	}
	w.saved = result
	w.render(rw, 200, "saved", result)
}

func readWizardForm(req *http.Request) (credentials, error) {
	var c credentials
	reader, err := req.MultipartReader()
	if err != nil {
		return c, errors.New("Choose the certificate and key using the setup form.")
	}
	const maxFile = 24 << 10
	fields := map[string][]byte{}
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return c, errors.New("The setup form is invalid. Reload this page and try again.")
		}
		name := part.FormName()
		_, duplicate := fields[name]
		file := name == "certificate" || name == "key"
		if duplicate || file != (part.FileName() != "") || (!file && name != "environment" && name != "nip" && name != "password") {
			return c, errors.New("The setup form is invalid. Reload this page and try again.")
		}
		limit := int64(1024)
		if file {
			limit = maxFile
		}
		value, err := io.ReadAll(io.LimitReader(part, limit+1))
		if err != nil || int64(len(value)) > limit {
			return c, errors.New("The .crt and .key files must each be smaller than 24 KB.")
		}
		fields[name] = value
	}
	c = credentials{Method: "certificate", Environment: string(fields["environment"]),
		NIP: strings.TrimSpace(string(fields["nip"])), Certificate: fields["certificate"],
		EncryptedKey: fields["key"], Password: string(fields["password"])}
	return c, c.validate()
}

func (s configStore) verifyAndSave(ctx context.Context, c credentials) (string, error) {
	cert, _, err := openIdentity(c)
	if err != nil {
		return "", err
	}
	client := newKsefClient(c)
	defer client.http.CloseIdleConnections()
	now := time.Now()
	if _, err := client.invoicePage(ctx, "Subject2", now.Add(-24*time.Hour), now, 0); err != nil {
		return "", err
	}
	cleaned, err := s.saveCertificate(c)
	if err != nil {
		return "", err
	}
	result := fmt.Sprintf("Connected to %s. Certificate expires %s.", strings.ToUpper(c.Environment), cert.NotAfter.UTC().Format(time.DateOnly))
	if !cleaned {
		result += " The system password store could not remove the previous KSeF password."
	}
	return result, nil
}
