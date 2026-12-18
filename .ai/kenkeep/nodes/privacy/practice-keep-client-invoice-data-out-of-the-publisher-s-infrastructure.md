---
type: practice
title: Keep client invoice data out of the publisher's infrastructure
description: >-
  Each client runs their own Worker in their own Cloudflare account; no shared
  proxy or shared bot ever relays client invoices.
tags:
  - byo
  - privacy
  - gdpr
  - architecture
kk_schema_version: 3
kk_id: practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure
kk_derived_from:
  - 'f6901497-26a5-4bc7-872e-4428fda1cfce:practice:0'
kk_relates_to:
  - map-ksef-worker-overview
  - map-ksef-data-storage
kk_depends_on: []
kk_confidence: high
---
KSeF Connector is bring-your-own: every client deploys their own Worker, D1 and KV in their own Cloudflare account, and the publisher never processes client invoice data. Designs that route requests or notifications through a server the publisher runs (a shared MCP proxy, a shared Telegram bot, a hosted connector) are rejected even when they would simplify setup.

Rationale: the publisher does not want to become a data processor under GDPR; invoice data staying in the client's account is also the product's main difference from hosted competitors.

<!-- kk:related:start -->
# Related

- Related: [map-ksef-worker-overview](../worker/map-ksef-worker-overview.md)
- Related: [map-ksef-data-storage](../worker/map-ksef-data-storage.md)
<!-- kk:related:end -->

<!-- kk:citations:start -->
# Citations

[1] f6901497-26a5-4bc7-872e-4428fda1cfce:practice:0
<!-- kk:citations:end -->
