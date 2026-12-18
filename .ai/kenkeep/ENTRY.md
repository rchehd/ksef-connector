---
schema_version: 3
nodes_hash: 'sha256:5a365216277ad37e06cd5073ac7a308019726aa5acd189f485f832e71ca1b42b'
node_count: 8
---
# kenkeep

> kenkeep navigation: the injected body above is the root index node, the top-level catalog of branches and root-level leaves. Do not expect the whole knowledge base here; descend on demand. Read the root index node, pick one or more branches whose intent and tags match your task (several branches can be relevant), and read those branch `index.md` nodes. Descend further only where the task needs it, opening only the leaves you have confirmed are relevant. Follow each leaf's `relates_to` and `depends_on` cross edges to reach related leaves in other branches. You decide how deep to go per branch.

## Branches
_None._

## Conventions (how we build)
- Open [**Log only technical fields in Workers Logs**](nodes/practice-log-technical-fields-only.md) to learn about: Logs carry time, operation, duration, error code and request id, never invoice or credential data #logging #privacy #worker
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](nodes/practice-credentials-direct-to-worker-route.md) to learn about: Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status #security #credentials #widgets
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](nodes/practice-verify-worker-locally.md) to learn about: Run the worker npm scripts from the repo root; tests never touch real KSeF #testing #workflow #worker

## Components (what exists)
- Open [**Codex plugin package is generated into worker/plugin-dist**](nodes/map-codex-plugin-package.md) to learn about: build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it against Agent Plugins schemas #plugin #codex #build
- Open [**Deployment wizard is a separate Worker with its own config**](nodes/map-deployment-wizard-worker.md) to learn about: Provisioner Worker in wrangler.provisioner.jsonc creates a user's Worker, D1 and KV via Cloudflare OAuth #deployment #provisioner #cloudflare
- Open [**KSeF Connector is a read-only MCP Worker per user**](nodes/map-ksef-worker-overview.md) to learn about: TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets #architecture #worker #mcp
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](nodes/map-ksef-language-setting.md) to learn about: Automatic follows the client language; scheduled notifications reuse the last saved client language #i18n #settings #notifications
- Open [**Where the Worker keeps secrets, sync state and invoice data**](nodes/map-ksef-data-storage.md) to learn about: Worker Secrets hold the key, D1 holds sync cursor and history, KSeF stays the source of full XML #storage #d1 #security
