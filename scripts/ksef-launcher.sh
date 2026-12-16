#!/bin/sh
set -eu

case "$(uname -s):$(uname -m)" in
  Linux:x86_64) target=linux-amd64 ;;
  Darwin:x86_64) target=darwin-amd64 ;;
  Darwin:arm64) target=darwin-arm64 ;;
  *) printf '%s\n' 'No KSeF Local build is available for this platform.' >&2; exit 1 ;;
esac

root=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec "$root/ksef-$target" "$@"
