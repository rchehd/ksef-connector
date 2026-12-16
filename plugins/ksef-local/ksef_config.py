import argparse
import getpass
import json
import os
import re
import stat
import tempfile
import warnings
from dataclasses import dataclass, field
from pathlib import Path


ENVIRONMENTS = {
    "test": "https://api-test.ksef.mf.gov.pl/v2/",
    "demo": "https://api-demo.ksef.mf.gov.pl/v2/",
    "production": "https://api.ksef.mf.gov.pl/v2/",
}
CONFIG_PATH = Path.home() / ".ksef-connector" / "credentials.json"


class ConfigError(ValueError):
    pass


@dataclass(frozen=True)
class Credentials:
    environment: str
    nip: str = field(repr=False)
    token: str = field(repr=False)

    def __post_init__(self) -> None:
        if self.environment not in ENVIRONMENTS:
            raise ConfigError("Choose a KSeF environment: test, demo, or production.")
        if not re.fullmatch(r"[0-9]{10}", self.nip):
            raise ConfigError("Enter the 10-digit NIP for this KSeF context.")
        if not isinstance(self.token, str) or not self.token or any(char.isspace() for char in self.token):
            raise ConfigError("Enter a KSeF token without whitespace.")


def load_credentials(path: Path = CONFIG_PATH) -> Credentials:
    try:
        metadata = path.lstat()
        if not stat.S_ISREG(metadata.st_mode) or (
            os.name != "nt" and metadata.st_mode & 0o077
        ):
            raise ConfigError("KSeF credentials must be a regular file readable only by you.")
        settings = json.loads(path.read_text(encoding="utf-8"))
        return Credentials(settings["environment"], settings["nip"], settings["token"])
    except FileNotFoundError:
        raise ConfigError("KSeF is not configured. Run ksef_config.py configure in your terminal.") from None
    except (OSError, KeyError, TypeError, json.JSONDecodeError):
        raise ConfigError("Cannot read the local KSeF configuration. Run setup again.") from None


def save_credentials(credentials: Credentials, path: Path = CONFIG_PATH) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    pending = tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=path.parent, delete=False
    )
    try:
        with pending:
            json.dump({
                "environment": credentials.environment,
                "nip": credentials.nip,
                "token": credentials.token,
            }, pending)
        Path(pending.name).replace(path)
    finally:
        Path(pending.name).unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="Configure credentials for KSeF Local.")
    commands = parser.add_subparsers(dest="action", required=True)
    configure = commands.add_parser("configure")
    configure.add_argument("--environment", choices=ENVIRONMENTS, default="test")
    commands.add_parser("clear")
    args = parser.parse_args()
    try:
        if args.action == "clear":
            CONFIG_PATH.unlink(missing_ok=True)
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
