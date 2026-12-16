import json
import tempfile
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import patch

import httpx
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID
from lxml import etree
from signxml import CanonicalizationMethod
from signxml.xades import XAdESSignatureConfiguration, XAdESVerifier

from ksef_certificate import AUTH_NS, open_identity, sign_auth_request
from ksef_config import CertificateCredentials, ConfigError, load_credentials, save_certificate
from setup_wizard import read_form, verify_and_save


def identity():
    now = datetime.now(UTC)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Fictional KSeF TEST")])
    key = ec.generate_private_key(ec.SECP256R1())
    certificate = (
        x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
        .serial_number(1).not_valid_before(now - timedelta(days=1))
        .not_valid_after(now + timedelta(days=1)).sign(key, hashes.SHA256())
    )
    password = "synthetic-test-password"
    return CertificateCredentials(
        "test", "5265877635", certificate.public_bytes(serialization.Encoding.PEM),
        key.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8,
                          serialization.BestAvailableEncryption(password.encode())), password,
    )


class CertificateSetupTests(unittest.TestCase):
    def setUp(self):
        self.credentials = identity()

    def test_xades_signature_verifies_and_contains_only_public_material(self):
        credentials = self.credentials
        signed = sign_auth_request(credentials, "synthetic-challenge")
        xml = etree.fromstring(signed)
        self.assertEqual(xml.findtext(f"{{{AUTH_NS}}}ContextIdentifier/{{{AUTH_NS}}}Nip"), credentials.nip)
        self.assertEqual(xml.findtext(f"{{{AUTH_NS}}}Challenge"), "synthetic-challenge")
        self.assertNotIn(credentials.password.encode(), signed)
        self.assertNotIn(b"PRIVATE KEY", signed)
        verification = XAdESVerifier().verify(
            xml, x509_cert=credentials.certificate,
            expect_config=XAdESSignatureConfiguration(
                default_reference_c14n_method=CanonicalizationMethod.CANONICAL_XML_1_0,
            ),
        )
        self.assertEqual(len(verification), 3)

    def test_rejects_mismatched_pair_and_bad_password(self):
        credentials = self.credentials
        other = identity()
        with self.assertRaisesRegex(ConfigError, "do not match"):
            open_identity(CertificateCredentials(
                "test", credentials.nip, credentials.certificate, other.encrypted_key, other.password,
            ))
        with self.assertRaisesRegex(ConfigError, "Cannot unlock"):
            open_identity(CertificateCredentials(
                "test", credentials.nip, credentials.certificate, credentials.encrypted_key, "wrong password",
            ))

    def test_browser_form_preserves_file_bytes(self):
        credentials = self.credentials
        request = httpx.Request("POST", "http://127.0.0.1/setup", data={
            "environment": "test", "nip": credentials.nip, "password": credentials.password,
        }, files={
            "certificate": ("test.crt", credentials.certificate),
            "key": ("test.key", credentials.encrypted_key),
        })
        self.assertEqual(read_form(request.headers["Content-Type"], request.read()), credentials)

    def test_saved_password_is_separate_and_replacement_removes_old_secret(self):
        passwords = {}

        def keyring(operation, key, *args):
            if operation == "set_password":
                passwords[key] = args[0]
            elif operation == "delete_password":
                del passwords[key]
            else:
                return passwords.get(key)

        with tempfile.TemporaryDirectory() as directory, patch("ksef_config.keyring_call", side_effect=keyring):
            path = Path(directory) / "credentials.json"
            self.assertTrue(save_certificate(self.credentials, path))
            first = json.loads(path.read_text())["secretId"]
            self.assertNotIn(self.credentials.password, path.read_text())
            self.assertEqual(load_credentials(path), self.credentials)
            replacement = identity()
            self.assertTrue(save_certificate(replacement, path))
            self.assertNotIn(first, passwords)
            self.assertEqual(load_credentials(path), replacement)

    def test_access_check_failure_keeps_previous_configuration(self):
        with patch("setup_wizard.KsefClient") as client, patch("setup_wizard.save_certificate") as save:
            client.return_value.invoice_page.return_value = {}
            with self.assertRaisesRegex(ValueError, "did not confirm invoice read access"):
                verify_and_save(self.credentials, Path("unused.json"))
            save.assert_not_called()
            client.return_value.close.assert_called_once()
