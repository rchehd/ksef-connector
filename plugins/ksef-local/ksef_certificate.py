from datetime import UTC, datetime

from cryptography import x509
from cryptography.exceptions import UnsupportedAlgorithm
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from lxml import etree
from signxml import CanonicalizationMethod, SignatureMethod
from signxml.xades import XAdESSigner

from ksef_config import CertificateCredentials, ConfigError


AUTH_NS = "http://ksef.mf.gov.pl/auth/token/2.0"


def open_identity(credentials: CertificateCredentials):
    try:
        certificate = (
            x509.load_pem_x509_certificate(credentials.certificate)
            if credentials.certificate.lstrip().startswith(b"-----BEGIN CERTIFICATE-----")
            else x509.load_der_x509_certificate(credentials.certificate)
        )
    except (ValueError, UnsupportedAlgorithm):
        raise ConfigError("Choose a valid KSeF authentication certificate (.crt).") from None

    password = credentials.password.encode("utf-8")
    try:
        load_key = (
            serialization.load_pem_private_key
            if credentials.encrypted_key.lstrip().startswith(b"-----BEGIN ")
            else serialization.load_der_private_key
        )
        key = load_key(credentials.encrypted_key, password=password)
    except (TypeError, ValueError, UnsupportedAlgorithm):
        raise ConfigError("Cannot unlock the .key file. Check the encrypted key and its password.") from None

    if not isinstance(key, (rsa.RSAPrivateKey, ec.EllipticCurvePrivateKey)):
        raise ConfigError("Choose a KSeF authentication certificate with an RSA or EC key.")
    if key.public_key() != certificate.public_key():
        raise ConfigError("The certificate and private key do not match. Choose the files for the same certificate.")
    if not certificate.not_valid_before_utc <= datetime.now(UTC) < certificate.not_valid_after_utc:
        raise ConfigError("This certificate is expired or is not valid yet.")
    return certificate, key


def sign_auth_request(credentials: CertificateCredentials, challenge: str) -> bytes:
    certificate, key = open_identity(credentials)
    document = etree.Element(f"{{{AUTH_NS}}}AuthTokenRequest", nsmap={None: AUTH_NS})
    etree.SubElement(document, f"{{{AUTH_NS}}}Challenge").text = challenge
    context = etree.SubElement(document, f"{{{AUTH_NS}}}ContextIdentifier")
    etree.SubElement(context, f"{{{AUTH_NS}}}Nip").text = credentials.nip
    etree.SubElement(document, f"{{{AUTH_NS}}}SubjectIdentifierType").text = "certificateSubject"
    signer = XAdESSigner(
        signature_algorithm=(
            SignatureMethod.RSA_SHA256 if isinstance(key, rsa.RSAPrivateKey) else SignatureMethod.ECDSA_SHA256
        ),
        c14n_algorithm=CanonicalizationMethod.CANONICAL_XML_1_0,
    )
    signed = signer.sign(document, key=key, cert=[certificate])
    return etree.tostring(signed, encoding="UTF-8", xml_declaration=True)
