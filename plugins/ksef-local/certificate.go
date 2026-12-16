package main

import (
	"crypto"
	"crypto/ecdsa"
	"crypto/rsa"
	"crypto/x509"
	"encoding/pem"
	"encoding/xml"
	"errors"
	"time"

	"github.com/invopop/xmldsig"
	"github.com/invopop/xmldsig/profiles/ksef"
	"github.com/youmark/pkcs8"
)

func openIdentity(c credentials) (*x509.Certificate, crypto.Signer, error) {
	der := c.Certificate
	if block, _ := pem.Decode(der); block != nil {
		der = block.Bytes
	}
	certificate, err := x509.ParseCertificate(der)
	if err != nil {
		return nil, nil, errors.New("Choose a valid KSeF authentication certificate (.crt).")
	}
	now := time.Now()
	if now.Before(certificate.NotBefore) || !now.Before(certificate.NotAfter) {
		return nil, nil, errors.New("This certificate is expired or is not valid yet.")
	}
	der = c.EncryptedKey
	if block, _ := pem.Decode(der); block != nil {
		der = block.Bytes
	}
	if c.Password == "" {
		return nil, nil, errors.New("Enter the private key password.")
	}
	key, params, err := pkcs8.ParsePrivateKey(der, []byte(c.Password))
	if err != nil || params == nil {
		return nil, nil, errors.New("Cannot unlock the .key file. Choose an encrypted PKCS#8 key and check its password.")
	}
	var signer crypto.Signer
	switch k := key.(type) {
	case *rsa.PrivateKey:
		signer = k
	case *ecdsa.PrivateKey:
		signer = k
	default:
		return nil, nil, errors.New("Choose a KSeF authentication certificate with an RSA or EC key.")
	}
	var matches bool
	switch pub := signer.Public().(type) {
	case *rsa.PublicKey:
		matches = pub.Equal(certificate.PublicKey)
	case *ecdsa.PublicKey:
		matches = pub.Equal(certificate.PublicKey)
	}
	if !matches {
		return nil, nil, errors.New("The certificate and private key do not match. Choose the files for the same certificate.")
	}
	return certificate, signer, nil
}

type authDocument struct {
	XMLName    xml.Name           `xml:"AuthTokenRequest"`
	Namespace  string             `xml:"xmlns,attr"`
	Challenge  string             `xml:"Challenge"`
	NIP        string             `xml:"ContextIdentifier>Nip"`
	Identifier string             `xml:"SubjectIdentifierType"`
	Signature  *xmldsig.Signature `xml:"ds:Signature,omitempty"`
}

func signAuth(c credentials, challenge string) ([]byte, error) {
	cert, key, err := openIdentity(c)
	if err != nil {
		return nil, err
	}
	doc := authDocument{
		Namespace:  "http://ksef.mf.gov.pl/auth/token/2.0",
		Challenge:  challenge,
		NIP:        c.NIP,
		Identifier: "certificateSubject",
	}
	unsigned, err := xml.Marshal(doc)
	if err != nil {
		return nil, errors.New("Could not prepare the KSeF authentication request.")
	}
	identity, err := xmldsig.NewCertificate(cert, key)
	if err != nil {
		return nil, errors.New("Could not prepare the certificate for KSeF authentication.")
	}
	doc.Signature, err = xmldsig.Sign(unsigned,
		xmldsig.WithCertificate(identity),
		xmldsig.WithXMLDSigConfig(ksef.XMLDSigConfig()),
		xmldsig.WithXAdESConfig(ksef.XAdESConfig()),
	)
	if err != nil {
		return nil, errors.New("Could not sign the KSeF authentication request.")
	}
	signed, err := xml.Marshal(doc)
	if err != nil {
		return nil, errors.New("Could not encode the signed KSeF authentication request.")
	}
	return append([]byte(xml.Header), signed...), nil
}
