import base64
import json
import os
import stat
import tempfile
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from cryptography.x509.oid import NameOID

from ksef_client import KsefClient, KsefError
from ksef_config import ConfigError, Credentials, load_credentials, save_credentials
from server import invoice_details, invoice_summary


class LocalKsefTests(unittest.TestCase):
    def test_authentication_rotation_refresh_and_incoming_page(self):
        now = datetime.now(UTC)
        expiry = now + timedelta(hours=1)
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Synthetic test certificate")])
        cert = (
            x509.CertificateBuilder().subject_name(name).issuer_name(name)
            .public_key(key.public_key()).serial_number(1)
            .not_valid_before(now - timedelta(days=1)).not_valid_after(expiry)
            .sign(key, hashes.SHA256())
        )
        credentials = Credentials("test", "5265877635", "synthetic-test-token")
        cert_requests = 0
        auth_requests = 0
        queried_tokens = []
        reference = "9efc978c-d35c-47dd-a014-dbf144dcdcc7"

        def token(value):
            return {"token": value, "validUntil": expiry.isoformat()}

        def respond(request):
            nonlocal cert_requests, auth_requests
            self.assertEqual(request.url.host, "api-test.ksef.mf.gov.pl")
            self.assertNotIn(credentials.token.encode(), request.content)
            match request.method, request.url.path:
                case "GET", "/v2/security/public-key-certificates":
                    cert_requests += 1
                    return httpx.Response(200, json=[{
                        "certificate": base64.b64encode(cert.public_bytes(serialization.Encoding.DER)).decode(),
                        "publicKeyId": f"key-{cert_requests}",
                        "validFrom": (now - timedelta(days=1)).isoformat(),
                        "validTo": expiry.isoformat(),
                        "usage": ["KsefTokenEncryption"],
                    }])
                case "POST", "/v2/auth/challenge":
                    return httpx.Response(200, json={"challenge": "synthetic", "timestampMs": 123456})
                case "POST", "/v2/auth/ksef-token":
                    auth_requests += 1
                    body = json.loads(request.content)
                    self.assertEqual(body["challenge"], "synthetic")
                    self.assertEqual(body["contextIdentifier"], {"type": "Nip", "value": credentials.nip})
                    self.assertEqual(body["publicKeyId"], f"key-{auth_requests}")
                    plaintext = key.decrypt(base64.b64decode(body["encryptedToken"]), padding.OAEP(
                        mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None
                    ))
                    self.assertEqual(plaintext, b"synthetic-test-token|123456")
                    if auth_requests == 1:
                        return httpx.Response(400, json={"errors": [{"code": 21470}]})
                    return httpx.Response(202, json={
                        "referenceNumber": reference, "authenticationToken": token("operation"),
                    })
                case "GET", path if path == f"/v2/auth/rev2/{reference}":
                    self.assertEqual(request.headers["Authorization"], "Bearer operation")
                    return httpx.Response(200, json={"status": {"code": 200}})
                case "POST", "/v2/auth/token/redeem":
                    self.assertEqual(request.headers["Authorization"], "Bearer operation")
                    return httpx.Response(200, json={"accessToken": token("access"), "refreshToken": token("refresh")})
                case "POST", "/v2/auth/token/refresh":
                    self.assertEqual(request.headers["Authorization"], "Bearer refresh")
                    return httpx.Response(200, json={"accessToken": token("renewed")})
                case "POST", "/v2/invoices/query/metadata":
                    body = json.loads(request.content)
                    self.assertEqual(body["subjectType"], "Subject2")
                    self.assertEqual(request.url.params["pageOffset"], "3")
                    queried_tokens.append(request.headers["Authorization"])
                    if len(queried_tokens) == 1:
                        return httpx.Response(401)
                    return httpx.Response(200, content=b'''{
                        "hasMore": true, "isTruncated": false,
                        "invoices": [{"grossAmount": 123.00, "seller": {"nip": "synthetic-id", "name": "Example"}}]
                    }''')
                case _:
                    self.fail(f"Unexpected KSeF method and path: {request.method} {request.url.path}")

        client = KsefClient(credentials, transport=httpx.MockTransport(respond))
        self.addCleanup(client.close)
        page = client.invoice_page("Subject2", now - timedelta(days=7), now, 3)
        self.assertEqual(cert_requests, 2)
        self.assertEqual(queried_tokens, ["Bearer access", "Bearer renewed"])
        self.assertEqual(invoice_summary(page["invoices"][0]), {"grossAmount": "123.00", "seller": "Example"})

    def test_local_credential_permissions(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "user-data" / "credentials.json"
            credentials = Credentials("demo", "5265877635", "synthetic-test-token")
            save_credentials(credentials, path)
            self.assertEqual(load_credentials(path), credentials)
            self.assertNotIn(credentials.token, repr(credentials))
            if os.name != "nt":
                self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
                path.chmod(0o644)
                with self.assertRaises(ConfigError):
                    load_credentials(path)

    def test_unsafe_xml_is_rejected(self):
        with self.assertRaisesRegex(KsefError, "unsupported invoice XML"):
            invoice_details(b'<!DOCTYPE Faktura><Faktura><Fa/></Faktura>')

    def test_invoice_xml_details_include_payment_date(self):
        result = invoice_details(b'''<Faktura xmlns="urn:synthetic:ksef">
            <Fa><P_2>TEST-1</P_2><P_15>123.00</P_15><KodWaluty>PLN</KodWaluty>
            <Platnosc><TerminPlatnosci><Termin>2026-12-31</Termin></TerminPlatnosci></Platnosc></Fa>
        </Faktura>''')
        self.assertEqual(result, {
            "invoiceNumber": "TEST-1", "grossAmount": "123.00", "currency": "PLN",
            "dueDates": ["2026-12-31"],
        })
