---
type: map
title: KSeF Connector is a read-only MCP Worker per user
description: >-
  TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with
  Sunpeak widgets
tags:
  - architecture
  - worker
  - mcp
kk_schema_version: 3
kk_id: map-ksef-worker-overview
kk_derived_from:
  - README.md
kk_relates_to: []
kk_depends_on: []
kk_confidence: high
---
KSeF Connector is a read-only MCP for Poland's KSeF 2.0. Each user deploys the TypeScript Worker (`worker/`) in their own Cloudflare account, backed by D1 and KV. Sunpeak widgets (`widgets/sunpeak/`) handle token or certificate setup, invoice previews, and notification history.

Clients (Codex, Claude) add the Worker's MCP address, approve access on its sign-in page, then use the **KSeF settings** widget to save a token or certificate.

<!-- kk:citations:start -->
# Citations

[1] [README.md](../../../../README.md)
<!-- kk:citations:end -->
