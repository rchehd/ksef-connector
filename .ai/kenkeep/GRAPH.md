---
schema_version: 3
nodes_hash: 'sha256:5a365216277ad37e06cd5073ac7a308019726aa5acd189f485f832e71ca1b42b'
node_count: 8
---
# kenkeep Graph

Total nodes: 8

## map-codex-plugin-package

- **kind:** map
- **title:** Codex plugin package is generated into worker/plugin-dist
- **path:** map-codex-plugin-package.md
- **tags:** plugin, codex, build
- **derived_from:** README.md

## map-deployment-wizard-worker

- **kind:** map
- **title:** Deployment wizard is a separate Worker with its own config
- **path:** map-deployment-wizard-worker.md
- **tags:** deployment, provisioner, cloudflare
- **derived_from:** README.md

## map-ksef-data-storage

- **kind:** map
- **title:** Where the Worker keeps secrets, sync state and invoice data
- **path:** map-ksef-data-storage.md
- **tags:** storage, d1, security
- **derived_from:** KSEF-WORKER-PLAN.local.md

## map-ksef-language-setting

- **kind:** map
- **title:** KSeF settings language: Automatic, en, pl, uk, ru
- **path:** map-ksef-language-setting.md
- **tags:** i18n, settings, notifications
- **derived_from:** README.md

## map-ksef-worker-overview

- **kind:** map
- **title:** KSeF Connector is a read-only MCP Worker per user
- **path:** map-ksef-worker-overview.md
- **tags:** architecture, worker, mcp
- **derived_from:** README.md

## practice-credentials-direct-to-worker-route

- **kind:** practice
- **title:** Send KSeF credentials only to the Worker's HTTPS route
- **path:** practice-credentials-direct-to-worker-route.md
- **tags:** security, credentials, widgets
- **derived_from:** KSEF-WORKER-PLAN.local.md

## practice-log-technical-fields-only

- **kind:** practice
- **title:** Log only technical fields in Workers Logs
- **path:** practice-log-technical-fields-only.md
- **tags:** logging, privacy, worker
- **derived_from:** KSEF-WORKER-PLAN.local.md

## practice-verify-worker-locally

- **kind:** practice
- **title:** Verify the Worker with local D1 and a fictional KSeF server
- **path:** practice-verify-worker-locally.md
- **tags:** testing, workflow, worker
- **derived_from:** README.md
