# KSeF Connector

A read-only MCP connector for Poland’s KSeF 2.0. KSeF Local runs on the computer where you install it in Codex and connects directly to the chosen KSeF environment.

## Install KSeF Local in Codex

You need Codex CLI, Python 3.12 or later, `uv` on your `PATH`, and Git credentials with read access to this private repository. On first launch `uv` installs the locked Python packages from PyPI.

```bash
codex plugin marketplace add https://github.com/rchehd/ksef-connector.git --ref main
codex plugin add ksef-local@ksef-connector
codex plugin marketplace list
```

Use the marketplace root shown by the last command as `<marketplace-root>`. Configure a dedicated token with only `przeglądanie faktur` for the chosen NIP. The default is TEST. For DEMO or PROD, switch `--environment` to `demo` or `production` and use credentials issued in that environment.

```bash
uv run --no-project --python ">=3.12" python "<marketplace-root>/plugins/ksef-local/ksef_config.py" configure --environment test
```

The setup prompts for NIP and hides the token input. The file `~/.ksef-connector/credentials.json` is local plaintext protected with owner-only permissions on POSIX. On Windows it inherits the permissions of your user directory. Keep it outside synced folders and Git. The connector keeps KSeF access and refresh tokens in memory and sends the encrypted credential only to the official endpoint for the configured environment. It returns selected invoice fields to Codex for use in the conversation.

Start a new Codex session and ask it to **check the local KSeF connection** or **list incoming invoices issued in a given date range**. The plugin also reads selected fields and due dates from supported FA invoice XML by KSeF number. Each listing covers one date range of up to 100 days and returns 20 records per page. For large results, narrow the date range. To remove the local credential, run the setup command with `clear` in place of `configure --environment test` and restart Codex. You can independently revoke the issued token in KSeF.

## Local access from Dot

Dot can delegate a local Codex task to a computer connected in its profile. Keep that computer online and the ChatGPT desktop app open. The Git marketplace installs KSeF Local on the Codex host. It does not publish an MCP server for Dot’s cloud runtime. Delegation with this particular local plugin still needs a device test. Offline-PC lookup and event notifications use a separately hosted connector and are outside the local plugin.

## Run local tests

```bash
PYTHONPATH=plugins/ksef-local uv run --locked --project plugins/ksef-local python -m unittest discover -s tests -v
```

## Run the demo

The demo serves one fictional invoice at `http://127.0.0.1:8085/mcp` and requires no credentials. It listens on the loopback interface.

```bash
uv sync --locked
uv run --locked python demo_server.py
```

In the Codex desktop app, add that URL under **Settings → MCP servers** with Streamable HTTP. For a CLI-only setup, run `codex mcp add ksef-demo --url http://127.0.0.1:8085/mcp`. In a Codex session, ask it to call `ksef_list_demo_invoices` and show the result. Expect the fictional invoice `DEMO/2026/001` for `123.00 PLN` and `synthetic: true`.

The server also supports stdio with `uv run --locked python demo_server.py --transport stdio`.

## Prepare the Dot test

For a test host that terminates HTTPS and sets `PORT`, run the synthetic server with `uv run --locked python demo_server.py --host 0.0.0.0 --port "$PORT"`. Use the host’s HTTPS URL with the `/mcp` path when connecting the private plugin.

Run `uv run --locked python demo_server.py --sample-event` to print the planned `invoice.received` payload. This local command prints JSON. Subscription registration, callback verification, and delivery are part of the next milestone.

The private HTTPS demo has already returned a synthetic invoice to Dot through a direct cloud tool call. Sending events and mobile push delivery remain separate tests.
