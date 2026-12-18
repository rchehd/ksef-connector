---
name: connect-worker
description: Set up or connect KSeF Connector. Use when KSeF tools such as ksef_open_setup are unavailable, or when the user asks to set up, connect, reconnect or change their KSeF Worker.
---

# Connect KSeF Connector

Each user runs their own KSeF Worker in their own Cloudflare account, so the plugin cannot ship its address. Never ask
for Cloudflare tokens, KSeF tokens, certificates or the owner access code in chat.

1. If the user has no Worker yet, call `ksef_connect` from the **KSeF Connector setup** server. Its widget deploys the
   Worker and shows the MCP address and owner access code. If the tool is unavailable, ask the user to connect
   **KSeF Connector setup** among the plugin's connectors, or to open https://ksef-deployment-wizard.keledones.workers.dev.
2. Add the Worker's MCP address (it ends in `/mcp`):
   - **Claude or ChatGPT on the web or in the app:** add a custom connector with the address in settings.
   - **Claude Code:** set the plugin option `worker_url` in `/config` or reinstall the plugin, then reconnect the
     `ksef` server in `/mcp`.
   - **Codex:** ask the user to run these commands with their address, then start a new session:

```sh
codex mcp add ksef --url https://<worker>/mcp
codex mcp login ksef
```

Signing in opens the Worker's page, where the user approves access with the owner access code. Then call
`ksef_open_setup` so the user can save a KSeF token or certificate in the **KSeF Connector settings** widget.
