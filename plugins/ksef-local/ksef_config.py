import argparse
import base64
import getpass
import json
import os
import re
import stat
import sys
import tempfile
import warnings
from dataclasses import dataclass, field
from pathlib import Path
from uuid import uuid4

from keyring.backend import KeyringBackend


ENVIRONMENTS = {
    "test": "https://api-test.ksef.mf.gov.pl/v2/",
    "demo": "https://api-demo.ksef.mf.gov.pl/v2/",
    "production": "https://api.ksef.mf.gov.pl/v2/",
}
CONFIG_PATH = Path.home() / ".ksef-connector" / "credentials.json"
KEYRING_SERVICE = "KSeF Local"


class ConfigError(ValueError):
    pass


@dataclass(frozen=True)
class Connection:
    environment: str
    nip: str = field(repr=False)

    def __post_init__(self) -> None:
        if self.environment not in ENVIRONMENTS:
            raise ConfigError("Choose a KSeF environment: test, demo, or production.")
        if not isinstance(self.nip, str) or not re.fullmatch(r"[0-9]{10}", self.nip):
            raise ConfigError("Enter the 10-digit NIP for this KSeF context.")


@dataclass(frozen=True)
class Credentials(Connection):
    token: str = field(repr=False)

    def __post_init__(self) -> None:
        super().__post_init__()
        if not isinstance(self.token, str) or not self.token or any(c.isspace() for c in self.token):
            raise ConfigError("Enter a KSeF token without whitespace.")


@dataclass(frozen=True)
class CertificateCredentials(Connection):
    certificate: bytes = field(repr=False)
    encrypted_key: bytes = field(repr=False)
    password: str = field(repr=False)

    def __post_init__(self) -> None:
        super().__post_init__()
        if not self.certificate or not self.encrypted_key or not self.password:
            raise ConfigError("Choose both files and enter the private key password.")


def os_keyring() -> KeyringBackend:
    if sys.platform == "win32":
        from keyring.backends.Windows import WinVaultKeyring

        backend = WinVaultKeyring()
        backend.persist = "local machine"
        return backend
    if sys.platform == "darwin":
        from keyring.backends.macOS import Keyring

        return Keyring()
    if sys.platform.startswith("linux"):
        from keyring.backends.SecretService import Keyring

        if "DBUS_SESSION_BUS_ADDRESS" not in os.environ:
            bus = Path(f"/run/user/{os.getuid()}/bus")
            if bus.is_socket():
                os.environ.setdefault("DBUS_SESSION_BUS_ADDRESS", f"unix:path={bus}")
        return Keyring()
    raise ConfigError("No supported system password store is available on this computer.")


def keyring_call(operation: str, secret_id: str, *args: str) -> str | None:
    try:
        keyring = os_keyring()
        return getattr(keyring, operation)(KEYRING_SERVICE, secret_id, *args)
    except Exception:
        raise ConfigError("Unlock the system password store and try again. On Linux, KSeF Local uses Secret Service.") from None


def read_settings(path: Path) -> dict:
    try:
        metadata = path.lstat()
        if not stat.S_ISREG(metadata.st_mode) or (
            os.name != "nt" and metadata.st_mode & 0o077
        ):
            raise ConfigError("KSeF credentials must be a regular file readable only by you.")
        if metadata.st_size > 128 * 1024:
            raise ConfigError("The local KSeF configuration is too large.")
        settings = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(settings, dict):
            raise ConfigError("The local KSeF configuration is invalid.")
        return settings
    except FileNotFoundError:
        return {}
    except (OSError, UnicodeError, json.JSONDecodeError):
        raise ConfigError("Cannot read the local KSeF configuration. Open KSeF setup again.") from None


def load_credentials(path: Path = CONFIG_PATH) -> Credentials | CertificateCredentials:
    settings = read_settings(path)
    if not settings:
        raise ConfigError("KSeF is not configured. Ask Codex to open the local KSeF setup wizard.")
    try:
        if settings.get("method") == "certificate":
            password = keyring_call("get_password", settings["secretId"])
            if password is None:
                raise ConfigError("The certificate password is missing. Import the certificate again.")
            return CertificateCredentials(
                settings["environment"], settings["nip"],
                base64.b64decode(settings["certificate"], validate=True),
                base64.b64decode(settings["encryptedKey"], validate=True), password,
            )
        return Credentials(settings["environment"], settings["nip"], settings["token"])
    except ConfigError:
        raise
    except (KeyError, TypeError, ValueError):
        raise ConfigError("The local KSeF configuration is invalid. Open KSeF setup again.") from None


def write_settings(settings: dict, path: Path) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    pending = tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, delete=False
    )
    try:
        with pending:
            json.dump(settings, pending)
        Path(pending.name).replace(path)
    finally:
        Path(pending.name).unlink(missing_ok=True)


def remove_password(secret_id: str) -> None:
    if keyring_call("get_password", secret_id) is not None:
        keyring_call("delete_password", secret_id)


def save_credentials(credentials: Credentials, path: Path = CONFIG_PATH) -> None:
    previous = read_settings(path)
    write_settings({
        "environment": credentials.environment,
        "nip": credentials.nip,
        "token": credentials.token,
    }, path)
    if secret_id := previous.get("secretId"):
        remove_password(secret_id)


def save_certificate(credentials: CertificateCredentials, path: Path = CONFIG_PATH) -> bool:
    previous = read_settings(path)
    secret_id = uuid4().hex
    keyring_call("set_password", secret_id, credentials.password)
    try:
        write_settings({
            "method": "certificate",
            "environment": credentials.environment,
            "nip": credentials.nip,
            "certificate": base64.b64encode(credentials.certificate).decode("ascii"),
            "encryptedKey": base64.b64encode(credentials.encrypted_key).decode("ascii"),
            "secretId": secret_id,
        }, path)
    except OSError:
        remove_password(secret_id)
        raise
    if old_secret_id := previous.get("secretId"):
        try:
            remove_password(old_secret_id)
        except ConfigError:
            return False
    return True


def clear_credentials(path: Path = CONFIG_PATH) -> None:
    if secret_id := read_settings(path).get("secretId"):
        remove_password(secret_id)
    path.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Configure credentials for KSeF Local.")
    commands = parser.add_subparsers(dest="action", required=True)
    configure = commands.add_parser("configure")
    configure.add_argument("--environment", choices=ENVIRONMENTS, default="test")
    commands.add_parser("clear")
    args = parser.parse_args()
    try:
        if args.action == "clear":
            clear_credentials()
            print("Local KSeF credentials cleared. Restart Codex to clear its active session.")
            return
        nip = input("KSeF NIP: ").strip()
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            token = getpass.getpass("Read-only KSeF token: ").strip()
        save_credentials(Credentials(args.environment, nip, token))
    except getpass.GetPassWarning:
        parser.exit(1, "Run setup in an interactive terminal that can hide token input.\n")
    except (EOFError, KeyboardInterrupt):
        parser.exit(1, "KSeF setup canceled.\n")
    except ConfigError as error:
        parser.exit(1, f"{error}\n")
    except OSError:
        parser.exit(1, "Cannot update the local KSeF credentials file.\n")
    print(f"Saved credentials locally for {args.environment}. Restart Codex to use them.")


if __name__ == "__main__":
    main()
