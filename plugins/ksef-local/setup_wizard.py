import hmac
from datetime import UTC, datetime, timedelta
from email import policy
from email.parser import BytesParser
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from secrets import token_urlsafe
from threading import Lock, Thread
from time import monotonic

from ksef_certificate import open_identity
from ksef_client import KsefClient, KsefError
from ksef_config import CONFIG_PATH, CertificateCredentials, ConfigError, save_certificate


FORM = Path(__file__).with_name("setup_wizard.html")
BOOTSTRAP = FORM.parent / "vendor" / "bootstrap" / "bootstrap.min.css"
LIFETIME = 600
MAX_FORM_BYTES = 64 * 1024
MAX_FILE_BYTES = 24 * 1024
_active_wizard: "SetupWizard | None" = None
_wizard_lock = Lock()


def read_form(content_type: str, body: bytes) -> CertificateCredentials:
    raw = f"Content-Type: {content_type}\r\n\r\n".encode("ascii") + body
    message = BytesParser(policy=policy.default).parsebytes(raw)
    if message.get_content_type() != "multipart/form-data" or not message.is_multipart():
        raise ConfigError("Choose the certificate and key using the setup form.")
    fields = {}
    for part in message.iter_parts():
        name = part.get_param("name", header="Content-Disposition")
        payload = part.get_payload(decode=True)
        if part.get_content_disposition() != "form-data" or name in fields or not isinstance(payload, bytes):
            raise ConfigError("The setup form is invalid. Reload this page and try again.")
        fields[name] = payload
    if set(fields) != {"environment", "nip", "certificate", "key", "password"}:
        raise ConfigError("Fill in the NIP, both files, and the private key password.")
    if max(len(fields["certificate"]), len(fields["key"])) > MAX_FILE_BYTES:
        raise ConfigError("The .crt and .key files must each be smaller than 24 KB.")
    return CertificateCredentials(
        fields["environment"].decode("ascii"), fields["nip"].decode("ascii").strip(),
        fields["certificate"], fields["key"], fields["password"].decode("utf-8"),
    )


def verify_and_save(credentials: CertificateCredentials, path: Path) -> str:
    certificate, _ = open_identity(credentials)
    client = KsefClient(credentials)
    try:
        now = datetime.now(UTC)
        page = client.invoice_page("Subject2", now - timedelta(days=1), now, 0)
        if not isinstance(page.get("invoices"), list):
            raise KsefError("KSeF did not confirm invoice read access.")
    finally:
        client.close()
    cleaned = save_certificate(credentials, path)
    expires = certificate.not_valid_after_utc.date().isoformat()
    result = f"Connected to {credentials.environment.upper()}. Certificate expires {expires}."
    if not cleaned:
        result += " The system password store could not remove the previous KSeF password."
    return result


class SetupWizard(ThreadingHTTPServer):
    timeout = 0.5

    def __init__(self, path: Path):
        self.template = FORM.read_text(encoding="utf-8").replace("{{bootstrap}}", BOOTSTRAP.read_text(encoding="utf-8"))
        super().__init__(("127.0.0.1", 0), SetupHandler)
        self.path = path
        self.token = token_urlsafe(32)
        self.host = f"127.0.0.1:{self.server_port}"
        self.expires = monotonic() + LIFETIME
        self.submit_lock = Lock()
        self.saved: str | None = None

    @property
    def url(self) -> str:
        return f"http://{self.host}/{self.token}"

    @property
    def active(self) -> bool:
        return self.saved is None and monotonic() < self.expires

    def run(self) -> None:
        with self:
            while self.active:
                self.handle_request()

    def handle_error(self, request, client_address) -> None:
        return


class SetupHandler(BaseHTTPRequestHandler):
    server: SetupWizard

    def setup(self) -> None:
        self.request.settimeout(8)
        super().setup()

    def log_message(self, format, *args) -> None:
        return

    def valid_request(self) -> bool:
        return (
            hmac.compare_digest(self.path, f"/{self.server.token}")
            and self.headers.get("Host") == self.server.host
            and monotonic() < self.server.expires
        )

    def render(self, status: int, message: str = "", stage: str = "") -> None:
        alert_class = {"error": "alert-danger", "saved": "alert-success"}.get(stage, "d-none")
        rendered = (self.server.template.replace("{{nonce}}", self.server.token)
                    .replace("{{alertClass}}", alert_class)
                    .replace("{{formClass}}", "d-none" if stage == "saved" else "")
                    .replace("{{message}}", escape(message))).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(rendered)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", (
            f"default-src 'none'; style-src 'nonce-{self.server.token}'; "
            "img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
        ))
        self.end_headers()
        self.wfile.write(rendered)

    def do_GET(self) -> None:
        if not self.valid_request():
            self.send_error(404)
            return
        if self.server.saved is not None:
            self.render(200, self.server.saved, "saved")
            return
        self.render(200)

    def do_POST(self) -> None:
        if not self.valid_request():
            self.send_error(404)
            return
        if self.headers.get("Origin") != f"http://{self.server.host}":
            self.send_error(403)
            return
        length = self.headers.get("Content-Length", "")
        if not length.isascii() or not length.isdecimal() or len(length) > 5:
            self.send_error(413)
            return
        size = int(length)
        if not 0 < size <= MAX_FORM_BYTES or self.headers.get("Transfer-Encoding"):
            self.send_error(413)
            return
        body = self.rfile.read(size)
        if len(body) != size:
            self.send_error(400)
            return
        with self.server.submit_lock:
            if not self.server.active:
                self.send_error(410)
                return
            try:
                credentials = read_form(self.headers.get("Content-Type", ""), body)
                result = verify_and_save(credentials, self.server.path)
            except (ConfigError, KsefError) as error:
                self.render(422, str(error), "error")
                return
            except OSError:
                self.render(422, "Cannot save the local configuration. Check your user folder permissions.", "error")
                return
            except Exception:
                self.render(422, "Could not verify the connection. Check the files and try again.", "error")
                return
            self.server.saved = result
            self.render(200, result, "saved")


def open_wizard(path: Path = CONFIG_PATH) -> str:
    global _active_wizard
    with _wizard_lock:
        if _active_wizard is None or not _active_wizard.active:
            _active_wizard = SetupWizard(path)
            Thread(target=_active_wizard.run, daemon=True).start()
        return _active_wizard.url
