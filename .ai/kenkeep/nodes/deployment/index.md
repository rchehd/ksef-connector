# kenkeep Index: deployment

↑ Parent: [kenkeep](../index.md)

> kenkeep navigation: the injected body above is the root index node, the top-level catalog of branches and root-level leaves. Do not expect the whole knowledge base here; descend on demand. Read the root index node, pick one or more branches whose intent and tags match your task (several branches can be relevant), and read those branch `index.md` nodes. Descend further only where the task needs it, opening only the leaves you have confirmed are relevant. Follow each leaf's `relates_to` and `depends_on` cross edges to reach related leaves in other branches. You decide how deep to go per branch.

> This index only orients you; leaves hold the durable guidance. Open at least one relevant leaf before acting.

## Subfolders
_None._

## Conventions (how we build)
_None yet._

## Components (what exists)
- Open [**Deployment wizard is a separate Worker with its own config**](map-deployment-wizard-worker.md) to learn about: Wizard Worker on workers.dev takes a user-created Cloudflare API token, deploys the release from KV, and updates deployed Workers in place. #deployment #provisioner #cloudflare
- Open [**Codex plugin package is generated into worker/plugin-dist**](map-codex-plugin-package.md) to learn about: build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas #plugin #codex #build
- Open [**License keys come from the shared keledones-license Worker**](map-license-keys-come-from-the-shared-keledones-license-worker.md) to learn about: Wizard checks or issues keys through the LICENSES service binding; client Workers accept only Ed25519-signed answers via a pinned wizard address and block KSeF after grace #licensing #deployment #worker #provisioner
- Open [**Users add their Worker as a custom connector by hand in web chat**](map-users-add-their-worker-as-a-custom-connector-by-hand-in-web-chat.md) to learn about: Web ChatGPT and Claude cannot register a per-user MCP server from a plugin, widget or agent; the user adds it in settings. #connectors #chatgpt #claude #onboarding
- Open [**Worker and plugin are versioned and released by separate tags**](map-worker-and-plugin-are-versioned-and-released-by-separate-tags.md) to learn about: worker-v<version> releases the Worker and redeploys the wizard; v<version> publishes the plugin through a PR to the Keledones marketplace. #ci #release #marketplace

## By topic

### #deployment
- Open [**Deployment wizard is a separate Worker with its own config**](map-deployment-wizard-worker.md) — Wizard Worker on workers.dev takes a user-created Cloudflare API token, deploys the release from KV, and updates deployed Workers in place.
- Open [**License keys come from the shared keledones-license Worker**](map-license-keys-come-from-the-shared-keledones-license-worker.md) — Wizard checks or issues keys through the LICENSES service binding; client Workers accept only Ed25519-signed answers via a pinned wizard address and block KSeF after grace
### #provisioner
- Open [**Deployment wizard is a separate Worker with its own config**](map-deployment-wizard-worker.md) — Wizard Worker on workers.dev takes a user-created Cloudflare API token, deploys the release from KV, and updates deployed Workers in place.
- Open [**License keys come from the shared keledones-license Worker**](map-license-keys-come-from-the-shared-keledones-license-worker.md) — Wizard checks or issues keys through the LICENSES service binding; client Workers accept only Ed25519-signed answers via a pinned wizard address and block KSeF after grace
### #build
- Open [**Codex plugin package is generated into worker/plugin-dist**](map-codex-plugin-package.md) — build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas
### #chatgpt
- Open [**Users add their Worker as a custom connector by hand in web chat**](map-users-add-their-worker-as-a-custom-connector-by-hand-in-web-chat.md) — Web ChatGPT and Claude cannot register a per-user MCP server from a plugin, widget or agent; the user adds it in settings.
### #ci
- Open [**Worker and plugin are versioned and released by separate tags**](map-worker-and-plugin-are-versioned-and-released-by-separate-tags.md) — worker-v<version> releases the Worker and redeploys the wizard; v<version> publishes the plugin through a PR to the Keledones marketplace.
### #claude
- Open [**Users add their Worker as a custom connector by hand in web chat**](map-users-add-their-worker-as-a-custom-connector-by-hand-in-web-chat.md) — Web ChatGPT and Claude cannot register a per-user MCP server from a plugin, widget or agent; the user adds it in settings.
### #cloudflare
- Open [**Deployment wizard is a separate Worker with its own config**](map-deployment-wizard-worker.md) — Wizard Worker on workers.dev takes a user-created Cloudflare API token, deploys the release from KV, and updates deployed Workers in place.
### #codex
- Open [**Codex plugin package is generated into worker/plugin-dist**](map-codex-plugin-package.md) — build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas
### #connectors
- Open [**Users add their Worker as a custom connector by hand in web chat**](map-users-add-their-worker-as-a-custom-connector-by-hand-in-web-chat.md) — Web ChatGPT and Claude cannot register a per-user MCP server from a plugin, widget or agent; the user adds it in settings.
### #licensing
- Open [**License keys come from the shared keledones-license Worker**](map-license-keys-come-from-the-shared-keledones-license-worker.md) — Wizard checks or issues keys through the LICENSES service binding; client Workers accept only Ed25519-signed answers via a pinned wizard address and block KSeF after grace
### #marketplace
- Open [**Worker and plugin are versioned and released by separate tags**](map-worker-and-plugin-are-versioned-and-released-by-separate-tags.md) — worker-v<version> releases the Worker and redeploys the wizard; v<version> publishes the plugin through a PR to the Keledones marketplace.
### #onboarding
- Open [**Design user setup for non-technical accountants in web chat**](../widgets/practice-design-user-setup-for-non-technical-accountants-in-web-chat.md) — Every user-facing step must work from ChatGPT or Claude in the browser or phone app, without a terminal.
- Open [**Users add their Worker as a custom connector by hand in web chat**](map-users-add-their-worker-as-a-custom-connector-by-hand-in-web-chat.md) — Web ChatGPT and Claude cannot register a per-user MCP server from a plugin, widget or agent; the user adds it in settings.
### #plugin
- Open [**Codex plugin package is generated into worker/plugin-dist**](map-codex-plugin-package.md) — build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas
### #release
- Open [**Worker and plugin are versioned and released by separate tags**](map-worker-and-plugin-are-versioned-and-released-by-separate-tags.md) — worker-v<version> releases the Worker and redeploys the wizard; v<version> publishes the plugin through a PR to the Keledones marketplace.
### #worker
- Open [**KSeF Connector is a read-only MCP Worker per user**](../worker/map-ksef-worker-overview.md) — TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets
- Open [**Log only technical fields in Workers Logs**](../worker/practice-log-technical-fields-only.md) — Logs carry time, operation, duration, error code and request id, never invoice or credential data
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](../worker/practice-verify-worker-locally.md) — Run the worker npm scripts from the repo root; tests never touch real KSeF