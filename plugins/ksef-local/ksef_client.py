import base64
import json
import logging
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from threading import Lock
from time import monotonic, sleep
from typing import Any

import httpx
from cryptography import x509
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa

from ksef_certificate import sign_auth_request
from ksef_config import CertificateCredentials, Credentials, ENVIRONMENTS


MAX_RESPONSE_BYTES = 5 * 1024 * 1024
TOKEN_LEEWAY = timedelta(seconds=15)
KSEF_NUMBER = re.compile(r"[1-9][0-9]{9}-[0-9]{8}-[0-9A-F]{6}-?[0-9A-F]{6}-[0-9A-F]{2}")
REFERENCE_NUMBER = re.compile(r"[A-Za-z0-9-]{36}")
logging.getLogger("httpx").setLevel(logging.WARNING)


class KsefError(ValueError):
    def __init__(self, message: str, *, status: int = 0, codes: tuple[int, ...] = ()):
        super().__init__(message)
        self.status = status
        self.codes = codes


def problem_codes(body: bytes | bytearray) -> tuple[int, ...]:
    try:
        data = json.loads(body)
        if not isinstance(data, dict):
            return ()
        legacy = data.get("exception") or {}
        details = legacy.get("exceptionDetailList", []) + data.get("errors", [])
        return tuple(
            int(code) for item in details if isinstance(item, dict)
            if (code := str(item.get("exceptionCode", item.get("code", ""))))
            and re.fullmatch(r"[0-9]{5}", code)
        )
    except (ValueError, TypeError, AttributeError):
        return ()


@dataclass(frozen=True)
class SessionToken:
    value: str = field(repr=False)
    expires: datetime

    @classmethod
    def from_ksef(cls, data: dict[str, Any]) -> "SessionToken":
        return cls(data["token"], datetime.fromisoformat(data["validUntil"]))

    def is_valid(self) -> bool:
        return self.expires > datetime.now(UTC) + TOKEN_LEEWAY


class KsefClient:
    def __init__(
        self, credentials: Credentials | CertificateCredentials, *, transport: httpx.BaseTransport | None = None,
    ):
        self.credentials = credentials
        self.http = httpx.Client(
            base_url=ENVIRONMENTS[credentials.environment],
            timeout=httpx.Timeout(8, connect=5),
            trust_env=False,
            follow_redirects=False,
            transport=transport,
        )
        self._access: SessionToken | None = None
        self._refresh: SessionToken | None = None
        self._auth_lock = Lock()

    def close(self) -> None:
        self.http.close()

    def _request(
        self, method: str, path: str, *, token: str | None = None,
        body: dict[str, Any] | None = None, params: dict[str, Any] | None = None,
        accept: str = "application/json", xml: bytes | None = None,
    ) -> bytes:
        headers = {"Accept": accept, "Accept-Encoding": "identity"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        if xml is not None:
            headers["Content-Type"] = "application/xml"
        try:
            with self.http.stream(method, path, headers=headers, json=body, content=xml, params=params) as response:
                content = bytearray()
                for chunk in response.iter_bytes(chunk_size=65536):
                    if len(content) + len(chunk) > MAX_RESPONSE_BYTES:
                        raise KsefError("The KSeF response exceeds the local size limit.")
                    content.extend(chunk)
                if not response.is_success:
                    status = response.status_code
                    message = {
                        401: "KSeF did not accept the credentials for this request.",
                        403: "KSeF denied access. Check the context and invoice read permission.",
                        404: "KSeF did not find the requested record.",
                        429: "KSeF rate limit reached. Try again later.",
                    }.get(status, f"KSeF returned HTTP {status}.")
                    retry_after = response.headers.get("Retry-After", "")
                    if status == 429 and re.fullmatch(r"[0-9]{1,6}", retry_after):
                        message += f" Retry after {retry_after} seconds."
                    raise KsefError(message, status=status, codes=problem_codes(content))
                return bytes(content)
        except httpx.RequestError:
            raise KsefError("Could not reach KSeF over HTTPS. Try again later.") from None

    def _json(self, method: str, path: str, **kwargs: Any) -> Any:
        try:
            return json.loads(self._request(method, path, **kwargs), parse_float=Decimal)
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise KsefError("KSeF returned an invalid JSON response.") from None

    def _init_token_authentication(self, credentials: Credentials) -> dict[str, Any]:
        now = datetime.now(UTC)
        certificates = self._json("GET", "security/public-key-certificates")
        eligible = (
            entry for entry in certificates
            if "KsefTokenEncryption" in entry["usage"]
            and datetime.fromisoformat(entry["validFrom"]) <= now
            < datetime.fromisoformat(entry["validTo"])
        )
        eligible = sorted(eligible, key=lambda item: datetime.fromisoformat(item["validFrom"]), reverse=True)
        for entry in eligible:
            der = base64.b64decode(entry["certificate"], validate=True)
            certificate = x509.load_der_x509_certificate(der)
            key = certificate.public_key()
            valid = certificate.not_valid_before_utc <= now < certificate.not_valid_after_utc
            if isinstance(key, rsa.RSAPublicKey) and valid:
                break
        else:
            raise KsefError("KSeF did not publish a current RSA token encryption certificate.")

        challenge = self._json("POST", "auth/challenge")
        plaintext = f"{credentials.token}|{challenge['timestampMs']}".encode()
        try:
            encrypted = key.encrypt(plaintext, padding.OAEP(
                mgf=padding.MGF1(hashes.SHA256()), algorithm=hashes.SHA256(), label=None
            ))
        except ValueError:
            raise KsefError("The token cannot be encrypted with the current KSeF certificate.") from None
        return self._json("POST", "auth/ksef-token", body={
            "challenge": challenge["challenge"],
            "contextIdentifier": {"type": "Nip", "value": credentials.nip},
            "encryptedToken": base64.b64encode(encrypted).decode("ascii"),
            "publicKeyId": entry["publicKeyId"],
        })

    def _init_authentication(self) -> dict[str, Any]:
        credentials = self.credentials
        if isinstance(credentials, CertificateCredentials):
            challenge = self._json("POST", "auth/challenge")
            signed = sign_auth_request(credentials, challenge["challenge"])
            return self._json("POST", "auth/xades-signature", xml=signed)
        try:
            return self._init_token_authentication(credentials)
        except KsefError as error:
            if 21470 not in error.codes:
                raise
            return self._init_token_authentication(credentials)

    def _login(self) -> None:
        init = self._init_authentication()
        reference = init["referenceNumber"]
        if not REFERENCE_NUMBER.fullmatch(reference):
            raise KsefError("KSeF returned an invalid authentication reference.")
        authentication = init["authenticationToken"]["token"]
        deadline = monotonic() + 15
        delay = 0.5
        while True:
            status = self._json("GET", f"auth/rev2/{reference}", token=authentication)["status"]["code"]
            if status == 200:
                break
            if status != 100:
                raise KsefError(f"KSeF authentication failed (status {int(status)}). Check the credentials and NIP.")
            if monotonic() + delay >= deadline:
                raise KsefError("KSeF authentication is still pending. Try again later.")
            sleep(delay)
            delay = min(delay * 2, 2)
        tokens = self._json("POST", "auth/token/redeem", token=authentication)
        self._access = SessionToken.from_ksef(tokens["accessToken"])
        self._refresh = SessionToken.from_ksef(tokens["refreshToken"])

    def access_token(self, rejected: str | None = None) -> str:
        with self._auth_lock:
            if self._access and self._access.is_valid() and self._access.value != rejected:
                return self._access.value
            if self._refresh and self._refresh.is_valid():
                try:
                    data = self._json("POST", "auth/token/refresh", token=self._refresh.value)
                    self._access = SessionToken.from_ksef(data["accessToken"])
                    return self._access.value
                except KsefError as error:
                    if error.status not in (400, 401, 403):
                        raise
                    self._refresh = None
            self._login()
            assert self._access is not None
            return self._access.value

    def _invoice_request(self, method: str, path: str, **kwargs: Any) -> bytes:
        token = self.access_token()
        try:
            return self._request(method, path, token=token, **kwargs)
        except KsefError as error:
            if error.status != 401:
                raise
            return self._request(method, path, token=self.access_token(rejected=token), **kwargs)

    def invoice_page(self, subject: str, start: datetime, end: datetime, page: int) -> dict[str, Any]:
        raw = self._invoice_request("POST", "invoices/query/metadata", params={
            "pageOffset": page, "pageSize": 20, "sortOrder": "Desc",
        }, body={
            "subjectType": subject,
            "dateRange": {"dateType": "Issue", "from": start.isoformat(), "to": end.isoformat()},
        })
        try:
            return json.loads(raw, parse_float=Decimal)
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise KsefError("KSeF returned an invalid invoice list.") from None

    def invoice_xml(self, ksef_number: str) -> bytes:
        if not KSEF_NUMBER.fullmatch(ksef_number):
            raise KsefError("Enter a valid KSeF reference number from the invoice list.")
        return self._invoice_request("GET", f"invoices/ksef/{ksef_number}", accept="application/xml")
