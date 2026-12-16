#!/usr/bin/env bash
set -euo pipefail

version=${1:?Version required}
builds=${2:?Build directory required}
output=${3:?Output directory required}
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  printf '%s\n' 'Expected a version in X.Y.Z format.' >&2
  exit 1
fi

root=$(cd "$(dirname "$0")/.." && pwd)
plugin="$output/plugins/ksef-local"
mkdir -p "$output/.agents/plugins" "$plugin/bin"
cp "$root/.agents/plugins/marketplace.json" "$output/.agents/plugins/marketplace.json"
cp "$root/plugins/ksef-local/vendor/bootstrap/LICENSE" "$plugin/LICENSE.bootstrap"
sed "s/\"version\": \"[^\"]*\"/\"version\": \"$version\"/" "$root/plugins/ksef-local/plugin.json" > "$plugin/plugin.json"
cat > "$plugin/mcp.json" <<'JSON'
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  "mcpServers": {
    "ksef": {
      "type": "stdio",
      "command": "./bin/ksef-connector",
      "cwd": "${PLUGIN_ROOT}"
    }
  }
}
JSON

install -m 755 "$root/scripts/ksef-launcher.sh" "$plugin/bin/ksef-connector"
install -m 755 "$builds/ksef-windows-amd64.exe" "$plugin/bin/ksef-connector.exe"
for target in linux-amd64 darwin-amd64 darwin-arm64; do
  install -m 755 "$builds/ksef-$target" "$plugin/bin/ksef-$target"
done
