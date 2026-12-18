---
type: map
title: 'Where the Worker keeps secrets, sync state and invoice data'
description: >-
  Worker Secrets hold CREDENTIAL_KEY; D1 holds the encrypted credential,
  encrypted invoice XML cache, sync cursor and delivery history
tags:
  - storage
  - d1
  - security
  - encryption
kk_schema_version: 3
kk_id: map-ksef-data-storage
kk_derived_from:
  - KSEF-WORKER-PLAN.local.md
  - 'f6901497-26a5-4bc7-872e-4428fda1cfce:map:0'
kk_relates_to:
  - practice-log-technical-fields-only
  - practice-credentials-direct-to-worker-route
kk_depends_on: []
kk_confidence: high
---
Worker Secrets hold `CREDENTIAL_KEY`, a random 32-byte key the wizard generates for each Worker. The KSeF token or certificate is stored in D1 (`connection.encrypted`) with AES-256-GCM under that key.

Invoice XML downloaded from KSeF is cached in D1 table `invoice_cache`, sealed with AES-256-GCM under a key derived from `CREDENTIAL_KEY` with HKDF (`worker/src/vault.ts`, info `ksef-data/v1`; additional data `<scope>:<ksef number>`). Every XML read goes through `invoiceXml` in `worker/src/service.ts`, which serves the cache first. Each scope (environment and NIP) keeps its 2000 most recently used invoices; disconnecting the credential deletes the scope's cache. Cache failures fall back to KSeF and log only a technical code.

D1 also stores the alert checkpoint and delivery history per scope. NIP, KSeF numbers and dates stay readable because queries need them.

<!-- kk:related:start -->
# Related

- Related: [practice-log-technical-fields-only](practice-log-technical-fields-only.md)
- Related: [practice-credentials-direct-to-worker-route](../privacy/practice-credentials-direct-to-worker-route.md)
<!-- kk:related:end -->

<!-- kk:citations:start -->
# Citations

[1] [KSEF-WORKER-PLAN.local.md](../../../../KSEF-WORKER-PLAN.local.md)
[2] f6901497-26a5-4bc7-872e-4428fda1cfce:map:0
<!-- kk:citations:end -->
