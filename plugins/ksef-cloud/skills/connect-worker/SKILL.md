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
2. Ask for the Worker's MCP address. It is not secret. Accept only `https://<worker>/mcp`, and never accept or ask for
   tokens or codes.
3. Register it:
   - **Claude or ChatGPT on the web or in the app (no shell):** ask the user to add a custom connector with the address in
     settings.
   - **Claude Code (shell):** find the plugin id with `claude plugin list` (for example `ksef-cloud@keledones-accounting`),
     then set the plugin option `worker_url`:

```sh
printf '%s' '{"worker_url":"https://<worker>/mcp"}' | claude plugin configure <plugin> --values-stdin
```

     Tell the user to run `/mcp`, select the plugin's `ksef` server and choose Authenticate.
   - **Codex (shell):** run the command below. It saves the server and starts the browser sign-in. If it says login support
     is unknown, run `codex mcp login ksef`. Tell the user to finish the sign-in in the browser and start a new session.

```sh
codex mcp add ksef --url https://<worker>/mcp
```

   Show each command and run it only after the user agrees. Report its output briefly.

Signing in opens the Worker's page, where the user approves access with the owner access code. Then call
`ksef_open_setup` so the user can save a KSeF token or certificate in the **KSeF Connector settings** widget.
