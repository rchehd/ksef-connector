package main

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"errors"
	"io"
	"math/big"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/youmark/pkcs8"
	"github.com/zalando/go-keyring"
)

func generatedIdentity(t *testing.T) credentials {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	template := &x509.Certificate{
		SerialNumber: big.NewInt(1), Subject: pkix.Name{CommonName: "Synthetic KSeF Test"},
		NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().Add(time.Hour), KeyUsage: x509.KeyUsageDigitalSignature,
	}
	cert, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil {
		t.Fatal(err)
	}
	const password = "synthetic-test-password"
	der, err := pkcs8.MarshalPrivateKey(key, []byte(password), nil)
	if err != nil {
		t.Fatal(err)
	}
	return credentials{Method: "certificate", Environment: "test", NIP: "1234567890", Password: password,
		Certificate:  pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: cert}),
		EncryptedKey: pem.EncodeToMemory(&pem.Block{Type: "ENCRYPTED PRIVATE KEY", Bytes: der})}
}

func TestCertificateStorageAndSigning(t *testing.T) {
	c := generatedIdentity(t)
	wrong := generatedIdentity(t)
	wrong.Certificate = c.Certificate
	if _, _, err := openIdentity(wrong); err == nil || !strings.Contains(err.Error(), "do not match") {
		t.Fatalf("mismatched key: %v", err)
	}
	if signed, err := signAuth(c, "synthetic-challenge"); err != nil || !strings.Contains(string(signed), "SignedProperties") {
		t.Fatalf("signing did not produce XAdES: %v", err)
	}
	secrets := map[string]string{}
	s := configStore{path: filepath.Join(t.TempDir(), "credentials.json"), secrets: secretStore{
		get: func(_, id string) (string, error) {
			if value, ok := secrets[id]; ok {
				return value, nil
			}
			return "", keyring.ErrNotFound
		},
		set:    func(_, id, value string) error { secrets[id] = value; return nil },
		delete: func(_, id string) error { delete(secrets, id); return nil },
	}}
	for i := 0; i < 2; i++ {
		if cleaned, err := s.saveCertificate(c); !cleaned || err != nil {
			t.Fatalf("could not save certificate: %v", err)
		}
	}
	if len(secrets) != 1 {
		t.Fatalf("retained %d passwords after replacement", len(secrets))
	}
	stored, err := s.read()
	if err != nil || stored.Password != "" {
		t.Fatalf("unexpected on-disk password or read failure: %v", err)
	}
	loaded, err := s.load(stored)
	if err != nil || loaded.Password != c.Password {
		t.Fatalf("could not reload the local password: %v", err)
	}
	if err := s.write(credentials{Environment: "test", NIP: c.NIP, Token: "synthetic-token"}); err != nil {
		t.Fatal(err)
	}
	stored, err = s.read()
	if err != nil {
		t.Fatal(err)
	}
	loaded, err = s.load(stored)
	if err != nil || loaded.Token != "synthetic-token" {
		t.Fatalf("legacy token did not load: %v", err)
	}
}

func TestWizardBootstrapStates(t *testing.T) {
	wizard := &setupWizard{token: "local-nonce"}
	for _, tc := range []struct {
		stage      string
		alertClass string
		formClass  string
	}{
		{alertClass: "d-none"},
		{stage: "error", alertClass: "alert-danger"},
		{stage: "saved", alertClass: "alert-success", formClass: "d-none"},
	} {
		t.Run(tc.stage, func(t *testing.T) {
			response := httptest.NewRecorder()
			wizard.render(response, http.StatusOK, tc.stage, "<test>")
			page := response.Body.String()
			for _, expected := range []string{
				"<style nonce=\"local-nonce\">", "Bootstrap  v5.3.9", "btn btn-primary",
				"class=\"alert " + tc.alertClass + "\"", "autocomplete=\"off\" class=\"" + tc.formClass + "\"",
				"&lt;test&gt;",
			} {
				if !strings.Contains(page, expected) {
					t.Errorf("page is missing %q", expected)
				}
			}
			if strings.Contains(page, "<script") || strings.Contains(page, "<link") || strings.Contains(page, "<test>") {
				t.Error("page loads external resources or renders an unescaped message")
			}
		})
	}
}

func TestPackagedMCP(t *testing.T) {
	binary := os.Getenv("KSEF_SMOKE_BINARY")
	if binary == "" {
		t.Skip("set KSEF_SMOKE_BINARY to test the packaged executable")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	command := exec.CommandContext(ctx, binary)
	command.Env = append(os.Environ(), "KSEF_LOCAL_CONFIG_DIR="+t.TempDir())
	client := mcp.NewClient(&mcp.Implementation{Name: "ksef-package-test", Version: "1"}, nil)
	session, err := client.Connect(ctx, &mcp.CommandTransport{Command: command}, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer session.Close()
	tools, err := session.ListTools(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(tools.Tools) != 4 {
		t.Fatalf("expected 4 tools, got %d", len(tools.Tools))
	}
	res, err := session.CallTool(ctx, &mcp.CallToolParams{Name: "ksef_check_connection"})
	if err != nil || !res.IsError {
		t.Fatalf("expected an unconfigured connection: %v", err)
	}
	res, err = session.CallTool(ctx, &mcp.CallToolParams{Name: "ksef_open_setup"})
	if err != nil || res.IsError {
		t.Fatalf("wizard tool failed: %v", err)
	}
	result, ok := res.StructuredContent.(map[string]any)
	if !ok {
		t.Fatal("wizard did not return structured content")
	}
	url, ok := result["setupUrl"].(string)
	if !ok || !strings.HasPrefix(url, "http://127.0.0.1:") {
		t.Fatal("wizard did not return a loopback URL")
	}
	web := &http.Client{Timeout: 5 * time.Second, Transport: &http.Transport{}}
	page, err := web.Get(url)
	if err != nil {
		t.Fatal(err)
	}
	defer page.Body.Close()
	data, err := io.ReadAll(page.Body)
	if err != nil || page.StatusCode != 200 || !strings.Contains(string(data), "Check connection and save") {
		t.Fatalf("could not load the packaged wizard: %v", err)
	}
	if page.Header.Get("Cache-Control") != "no-store" {
		t.Fatal("wizard page allows caching")
	}
	denied, err := web.Post(url, "text/plain", strings.NewReader("cross origin"))
	if err != nil {
		t.Fatal(err)
	}
	defer denied.Body.Close()
	if denied.StatusCode != http.StatusForbidden {
		t.Fatal("setup accepted a cross-origin request")
	}
}

func TestUnconfiguredCredentials(t *testing.T) {
	store := configStore{path: filepath.Join(t.TempDir(), "credentials.json")}
	if _, err := store.read(); !errors.Is(err, errUnconfigured) {
		t.Fatalf("expected unconfigured credentials: %v", err)
	}
}
