---
okf_version: '0.1'
---
# kenkeep Index

> kenkeep navigation: the injected body above is the root index node, the top-level catalog of branches and root-level leaves. Do not expect the whole knowledge base here; descend on demand. Read the root index node, pick one or more branches whose intent and tags match your task (several branches can be relevant), and read those branch `index.md` nodes. Descend further only where the task needs it, opening only the leaves you have confirmed are relevant. Follow each leaf's `relates_to` and `depends_on` cross edges to reach related leaves in other branches. You decide how deep to go per branch.

> This index only orients you; leaves hold the durable guidance. Open at least one relevant leaf before acting.

## Subfolders
_None._

## Conventions (how we build)
- Open [**Log only technical fields in Workers Logs**](practice-log-technical-fields-only.md) to learn about: Logs carry time, operation, duration, error code and request id, never invoice or credential data #logging #privacy #worker
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](practice-credentials-direct-to-worker-route.md) to learn about: Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status #security #credentials #widgets
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](practice-verify-worker-locally.md) to learn about: Run the worker npm scripts from the repo root; tests never touch real KSeF #testing #workflow #worker

## Components (what exists)
- Open [**Codex plugin package is generated into worker/plugin-dist**](map-codex-plugin-package.md) to learn about: build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas #plugin #codex #build
- Open [**Deployment wizard is a separate Worker with its own config**](map-deployment-wizard-worker.md) to learn about: Provisioner Worker in wrangler.provisioner.jsonc creates a user's Worker, D1 and KV via Cloudflare OAuth #deployment #provisioner #cloudflare
- Open [**KSeF Connector is a read-only MCP Worker per user**](map-ksef-worker-overview.md) to learn about: TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets #architecture #worker #mcp
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](map-ksef-language-setting.md) to learn about: Automatic follows the client language; scheduled notifications reuse the last saved client language #i18n #settings #notifications
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) to learn about: Worker Secrets hold the key, D1 holds sync cursor and history, KSeF stays the source of full XML #storage #d1 #security

## By topic

### #worker
- Open [**KSeF Connector is a read-only MCP Worker per user**](map-ksef-worker-overview.md) — TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets
- Open [**Log only technical fields in Workers Logs**](practice-log-technical-fields-only.md) — Logs carry time, operation, duration, error code and request id, never invoice or credential data
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](practice-verify-worker-locally.md) — Run the worker npm scripts from the repo root; tests never touch real KSeF
### #security
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](practice-credentials-direct-to-worker-route.md) — Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) — Worker Secrets hold the key, D1 holds sync cursor and history, KSeF stays the source of full XML
### #architecture
- Open [**KSeF Connector is a read-only MCP Worker per user**](map-ksef-worker-overview.md) — TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets
### #build
- Open [**Codex plugin package is generated into worker/plugin-dist**](map-codex-plugin-package.md) — build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas
### #cloudflare
- Open [**Deployment wizard is a separate Worker with its own config**](map-deployment-wizard-worker.md) — Provisioner Worker in wrangler.provisioner.jsonc creates a user's Worker, D1 and KV via Cloudflare OAuth
### #codex
- Open [**Codex plugin package is generated into worker/plugin-dist**](map-codex-plugin-package.md) — build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas
### #credentials
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](practice-credentials-direct-to-worker-route.md) — Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status
### #d1
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) — Worker Secrets hold the key, D1 holds sync cursor and history, KSeF stays the source of full XML
### #deployment
- Open [**Deployment wizard is a separate Worker with its own config**](map-deployment-wizard-worker.md) — Provisioner Worker in wrangler.provisioner.jsonc creates a user's Worker, D1 and KV via Cloudflare OAuth
### #i18n
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](map-ksef-language-setting.md) — Automatic follows the client language; scheduled notifications reuse the last saved client language
### #logging
- Open [**Log only technical fields in Workers Logs**](practice-log-technical-fields-only.md) — Logs carry time, operation, duration, error code and request id, never invoice or credential data
### #mcp
- Open [**KSeF Connector is a read-only MCP Worker per user**](map-ksef-worker-overview.md) — TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets
### #notifications
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](map-ksef-language-setting.md) — Automatic follows the client language; scheduled notifications reuse the last saved client language
### #plugin
- Open [**Codex plugin package is generated into worker/plugin-dist**](map-codex-plugin-package.md) — build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas
### #privacy
- Open [**Log only technical fields in Workers Logs**](practice-log-technical-fields-only.md) — Logs carry time, operation, duration, error code and request id, never invoice or credential data
### #provisioner
- Open [**Deployment wizard is a separate Worker with its own config**](map-deployment-wizard-worker.md) — Provisioner Worker in wrangler.provisioner.jsonc creates a user's Worker, D1 and KV via Cloudflare OAuth
### #settings
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](map-ksef-language-setting.md) — Automatic follows the client language; scheduled notifications reuse the last saved client language
### #storage
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) — Worker Secrets hold the key, D1 holds sync cursor and history, KSeF stays the source of full XML
### #testing
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](practice-verify-worker-locally.md) — Run the worker npm scripts from the repo root; tests never touch real KSeF
### #widgets
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](practice-credentials-direct-to-worker-route.md) — Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status
### #workflow
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](practice-verify-worker-locally.md) — Run the worker npm scripts from the repo root; tests never touch real KSeF
