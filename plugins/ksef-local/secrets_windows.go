package main

import (
	"encoding/binary"
	"errors"
	"unicode/utf16"

	"github.com/danieljoos/wincred"
	"github.com/zalando/go-keyring"
)

func init() {
	systemSecrets = secretStore{getWindowsPassword, setWindowsPassword, deleteWindowsPassword}
}

func windowsCredential(service, user string) (*wincred.GenericCredential, error) {
	for _, target := range []string{user + "@" + service, service} {
		item, err := wincred.GetGenericCredential(target)
		if errors.Is(err, wincred.ErrElementNotFound) {
			continue
		}
		if err != nil {
			return nil, err
		}
		if item.UserName == user {
			return item, nil
		}
	}
	return nil, keyring.ErrNotFound
}

func getWindowsPassword(service, user string) (string, error) {
	item, err := windowsCredential(service, user)
	if err != nil {
		return "", err
	}
	if len(item.CredentialBlob)%2 != 0 {
		return "", errKeyring
	}
	units := make([]uint16, len(item.CredentialBlob)/2)
	for i := range units {
		units[i] = binary.LittleEndian.Uint16(item.CredentialBlob[i*2:])
	}
	return string(utf16.Decode(units)), nil
}

func setWindowsPassword(service, user, password string) error {
	item := wincred.NewGenericCredential(user + "@" + service)
	item.UserName = user
	item.Persist = wincred.PersistLocalMachine
	for _, unit := range utf16.Encode([]rune(password)) {
		item.CredentialBlob = binary.LittleEndian.AppendUint16(item.CredentialBlob, unit)
	}
	return item.Write()
}

func deleteWindowsPassword(service, user string) error {
	item, err := windowsCredential(service, user)
	if err != nil {
		return err
	}
	return item.Delete()
}
