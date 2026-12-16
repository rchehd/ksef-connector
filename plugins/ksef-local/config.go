package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"unicode"

	"github.com/zalando/go-keyring"
)

const keyringService = "KSeF Local"

var (
	environments = map[string]string{
		"test":       "https://api-test.ksef.mf.gov.pl/v2/",
		"demo":       "https://api-demo.ksef.mf.gov.pl/v2/",
		"production": "https://api.ksef.mf.gov.pl/v2/",
	}
	nipPattern      = regexp.MustCompile(`^[0-9]{10}$`)
	secretPattern   = regexp.MustCompile(`^[0-9a-f]{32}$`)
	errUnconfigured = errors.New("KSeF is not configured. Open the local KSeF setup wizard.")
	errKeyring      = errors.New("Unlock the system password store and try again. On Linux, KSeF Local uses Secret Service.")
)

type credentials struct {
	Method       string `json:"method,omitempty"`
	Environment  string `json:"environment"`
	NIP          string `json:"nip"`
	Token        string `json:"token,omitempty"`
	Certificate  []byte `json:"certificate,omitempty"`
	EncryptedKey []byte `json:"encryptedKey,omitempty"`
	SecretID     string `json:"secretId,omitempty"`
	Password     string `json:"-"`
}

func (c credentials) validate() error {
	if environments[c.Environment] == "" {
		return errors.New("Choose a KSeF environment: TEST, DEMO, or Production.")
	}
	if !nipPattern.MatchString(c.NIP) {
		return errors.New("Enter the 10-digit NIP for this KSeF context.")
	}
	switch c.Method {
	case "certificate":
		if len(c.Certificate) == 0 || len(c.EncryptedKey) == 0 || c.Password == "" {
			return errors.New("Choose both files and enter the private key password.")
		}
	case "", "token":
		if c.Token == "" || strings.ContainsFunc(c.Token, unicode.IsSpace) {
			return errors.New("Enter a KSeF token without whitespace.")
		}
	default:
		return errors.New("The local KSeF configuration is invalid. Open KSeF setup again.")
	}
	return nil
}

type secretStore struct {
	get    func(string, string) (string, error)
	set    func(string, string, string) error
	delete func(string, string) error
}

var systemSecrets = secretStore{keyring.Get, keyring.Set, keyring.Delete}

type configStore struct {
	path    string
	secrets secretStore
}

func configureSessionBus() {
	if runtime.GOOS != "linux" || os.Getenv("DBUS_SESSION_BUS_ADDRESS") != "" {
		return
	}
	path := fmt.Sprintf("/run/user/%d/bus", os.Getuid())
	if info, err := os.Stat(path); err == nil && info.Mode()&os.ModeSocket != 0 {
		_ = os.Setenv("DBUS_SESSION_BUS_ADDRESS", "unix:path="+path)
	}
}

func (s configStore) read() (credentials, error) {
	var c credentials
	info, err := os.Lstat(s.path)
	if errors.Is(err, os.ErrNotExist) {
		return c, errUnconfigured
	}
	errRead := errors.New("Cannot read the local KSeF configuration. Open KSeF setup again.")
	if err != nil {
		return c, errRead
	}
	if !info.Mode().IsRegular() || (runtime.GOOS != "windows" && info.Mode().Perm()&0o077 != 0) {
		return c, errors.New("KSeF credentials must be a regular file readable only by you.")
	}
	f, err := os.Open(s.path)
	if err != nil {
		return c, errRead
	}
	defer f.Close()
	const limit = 128 << 10
	data, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil || len(data) > limit || json.Unmarshal(data, &c) != nil {
		return c, errRead
	}
	return c, nil
}

func (s configStore) load(c credentials) (credentials, error) {
	if c.Method == "certificate" {
		if !secretPattern.MatchString(c.SecretID) {
			return c, errors.New("The certificate configuration is invalid. Import the certificate again.")
		}
		password, err := s.secrets.get(keyringService, c.SecretID)
		if errors.Is(err, keyring.ErrNotFound) {
			return c, errors.New("The certificate password is missing. Import the certificate again.")
		}
		if err != nil {
			return c, errKeyring
		}
		c.Password = password
	}
	return c, c.validate()
}

func (s configStore) saveCertificate(c credentials) (bool, error) {
	previous, err := s.read()
	if err != nil && !errors.Is(err, errUnconfigured) {
		return false, err
	}
	var id [16]byte
	if _, err := rand.Read(id[:]); err != nil {
		return false, errors.New("Could not generate a secure credential identifier.")
	}
	c.SecretID = hex.EncodeToString(id[:])
	if err := s.secrets.set(keyringService, c.SecretID, c.Password); err != nil {
		return false, errKeyring
	}
	if err := s.write(c); err != nil {
		_ = s.secrets.delete(keyringService, c.SecretID)
		return false, err
	}
	if secretPattern.MatchString(previous.SecretID) {
		err := s.secrets.delete(keyringService, previous.SecretID)
		return err == nil || errors.Is(err, keyring.ErrNotFound), nil
	}
	return true, nil
}

func (s configStore) write(c credentials) error {
	dir := filepath.Dir(s.path)
	errSave := errors.New("Cannot save the local configuration. Check your user folder permissions.")
	if os.MkdirAll(dir, 0o700) != nil {
		return errSave
	}
	file, err := os.CreateTemp(dir, ".credentials-*")
	if err != nil {
		return errSave
	}
	defer os.Remove(file.Name())
	writeErr := json.NewEncoder(file).Encode(c)
	closeErr := file.Close()
	if writeErr != nil || closeErr != nil || os.Rename(file.Name(), s.path) != nil {
		return errSave
	}
	return nil
}
