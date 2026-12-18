---
name: connect-worker
description: Connect the KSeF Worker MCP server. Use when KSeF tools such as ksef_open_setup are unavailable, or when the user asks to connect, reconnect or change their KSeF Worker.
---

# Connect the KSeF Worker

Each user runs their own KSeF Worker, so the plugin cannot ship its address. Ask the user for the MCP address shown
after deployment (it ends in `/mcp`) and never ask for KSeF tokens, certificates or the owner access code in chat.

- **Claude Code:** the address is the plugin option `worker_url`. Ask the user to set it in `/config` or reinstall the
  plugin, then reconnect the `ksef` server in `/mcp`.
- **Codex:** ask the user to run these commands with their address, then start a new session:

```sh
codex mcp add ksef --url https://<worker>/mcp
codex mcp login ksef
```

The login opens the Worker's sign-in page, where the user approves access with the owner access code. Then call
`ksef_open_setup` so the user can save a KSeF token or certificate in the **KSeF Connector settings** widget.
