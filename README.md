# KSeF Connector

A read-only MCP connector for Poland’s KSeF 2.0. KSeF Local runs on the computer where you install it in Codex and connects directly to the chosen KSeF environment.

## Install KSeF Local in Codex

You need Codex and Git credentials with read access to this private repository. The `marketplace-go` branch contains the release package built by GitHub Actions. Codex launches its binary for Windows x64, macOS Apple Silicon or Intel, or Linux x64. The package includes all four builds and selects the executable for your computer on launch. Your computer needs no Go, Python, or `uv` installation for this version.

```bash
codex plugin marketplace add https://github.com/rchehd/ksef-connector.git --ref marketplace-go
codex plugin add ksef-local@ksef-connector
```

If the marketplace is already registered from the Python release on `main`, run `codex plugin marketplace remove ksef-connector` before adding the Go branch. KSeF credentials are stored separately from the marketplace registration.

### Connect with a certificate from Codex

1. In a **local** Codex session, ask **Open the local KSeF setup wizard**. Confirm the MCP tool call if Codex asks, then open the returned link in the browser on this same computer. The link expires after 10 minutes.
2. Select your KSeF environment, enter the company's 10-digit NIP, then choose the certificate `.crt` and matching encrypted private key `.key`. Use a KSeF **type 1** certificate issued for **Uwierzytelnienie w systemie KSeF**. [KSeF certificate guide](https://ksef.podatki.gov.pl/informacje-ogolne-ksef-20/certyfikaty-ksef/)
3. Enter the private key password on the local page and select **Check connection and save**. The wizard checks the file pair and asks KSeF for invoice read access before saving. Codex will use the saved configuration on its next KSeF call.

The form runs on `127.0.0.1`. It accepts encrypted PKCS#8 private keys in PEM or DER format. It saves the encrypted private key and certificate in your user directory and puts the password in the system password store. Keep that store available for Codex to read the key. KSeF receives the signed authentication request. Open the setup wizard again to replace an expiring certificate. On Linux, the wizard uses the desktop session's Secret Service, such as GNOME Keyring.

### Use an existing token or the Python development version

The Go release can read an existing token from `~/.ksef-connector/credentials.json`. The Python configuration utility in a source checkout can still configure or clear a token. Running that development utility requires `uv` and Python 3.12 or later. Configure a dedicated token with only `przeglądanie faktur` for the chosen NIP. The default is TEST. For DEMO or PROD, switch `--environment` to `demo` or `production` and use credentials issued in that environment.

```bash
uv run --locked --project plugins/ksef-local python plugins/ksef-local/ksef_config.py configure --environment test
```

The setup prompts for NIP and hides the token input. The file `~/.ksef-connector/credentials.json` is local plaintext protected with owner-only permissions on POSIX. On Windows it inherits the permissions of your user directory. Keep it outside synced folders and Git. The connector keeps KSeF access and refresh tokens in memory and sends the encrypted credential only to the official endpoint for the configured environment. It returns selected invoice fields to Codex for use in the conversation.

Start a new Codex session and ask it to **check the local KSeF connection** or **list incoming invoices issued in a given date range**. The plugin also reads selected fields and due dates from supported FA invoice XML by KSeF number. Each listing covers one date range of up to 100 days and returns 20 records per page. For large results, narrow the date range. To remove the local credential, run the setup command with `clear` in place of `configure --environment test` and restart Codex. You can independently revoke the issued token in KSeF.

## Use KSeF Local from Dot

1. Install and configure KSeF Local on the computer that will run Codex. Check the connection in a local Codex session first.
2. In the ChatGPT desktop app on that computer, select **Dot** in the sidebar. Open **Dot ›** under the avatar at the top of the conversation to show Dot’s profile.
3. In **Devices** (called **Computers** in the documentation), find the entry marked **This computer**. Select **Allow** and confirm **Allow access**. The device should show **Access allowed**.
4. Keep that computer online and the ChatGPT desktop app open. Ask Dot to run the task on that specific computer and use the local KSeF MCP.

> Start a local Codex task on my connected computer and use KSeF Local to list incoming invoices issued this month. Show the invoice numbers, suppliers, and totals.

You can send the same request from the ChatGPT mobile app. The local MCP runs on the connected computer. When that computer is offline, invoice lookup requires a separately hosted connector. [Connect your computer to Dot](https://learn.chatgpt.com/docs/dots/computers-and-apps#connect-your-computers)

If Dot can see the project but cannot see the MCP, ask it to create a new **local Codex thread** on the connected computer. A cloud thread can attach to the same project while still lacking access to the computer’s stdio MCP servers.

### Test Dot with a fictional invoice

With `uv` installed, run the following in a terminal. Replace `/absolute/path/to/ksef_connector` with the path to your checkout.

```bash
codex mcp add ksef-local-mock -- uv run --locked --project /absolute/path/to/ksef_connector python /absolute/path/to/ksef_connector/demo_server.py --transport stdio
```

Ask Dot to start a local Codex task on that computer, call `ksef_list_demo_invoices` from `ksef-local-mock`, and report the invoice number and total. Expect `DEMO/2026/001` for `123.00 PLN`. The mock uses fictional data and needs no KSeF token. Remove its registration with `codex mcp remove ksef-local-mock` after testing.

Verified end to end with Dot delegating to a local Codex thread and calling the mock over stdio.

## Run local tests

```bash
go build -o /tmp/ksef-connector ./plugins/ksef-local
KSEF_SMOKE_BINARY=/tmp/ksef-connector go test ./...
```

The smoke test launches the built binary over stdio, checks the tool list, and opens the local setup page using an isolated configuration.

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

## Build and publish the Go marketplace

The `KSeF Local Go` workflow runs native build and MCP smoke tests on all four supported targets. A push of a version tag in `vX.Y.Z` form builds that version and publishes the assembled plugin to `marketplace-go` after the matrix passes. The deployed manifest and binaries are installed together from the same Git snapshot. Subsequent versions can be fetched with `codex plugin marketplace upgrade ksef-connector`.

The Go connector serves local stdio MCP. A separate hosted deployment would need a Streamable HTTP endpoint, its own authentication, and server-side access to KSeF signing credentials. Dot notification delivery is a separate test.
