# KSeF Connector

A read-only MCP connector for Poland’s KSeF 2.0, designed for invoice lookups in Codex and Dot and notifications for new incoming invoices.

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

## Next milestone

1. Connect the demo through a private HTTPS MCP plugin and confirm a direct tool call from Dot.
2. Add a synthetic `invoice.received` event and confirm that Dot can subscribe, react while the local computer is offline, and unsubscribe. Check the in-chat message and mobile notification separately.
3. Implement read-only authentication and invoice retrieval against KSeF TEST. Verify pagination and the checkpoint used to find newly stored invoices before adding production credentials.

The hosted plugin will link each account through OAuth and use its separate KSeF credential for invoice reads. Store the KSeF credential on the server and keep it out of MCP tool inputs and responses.
