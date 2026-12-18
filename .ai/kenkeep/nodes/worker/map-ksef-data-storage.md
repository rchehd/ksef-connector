---
type: map
title: 'Where the Worker keeps secrets, sync state and invoice data'
description: >-
  Worker Secrets hold the key, D1 holds sync cursor and history, KSeF stays the
  source of full XML
tags:
  - storage
  - d1
  - security
kk_schema_version: 3
kk_id: map-ksef-data-storage
kk_derived_from:
  - KSEF-WORKER-PLAN.local.md
kk_relates_to: []
kk_depends_on: []
kk_confidence: medium
---
Worker Secrets hold the encryption key; the user's KSeF credentials are stored encrypted in the user's own account. D1 stores the last sync point, the invoice reference, batch state and the confirmed-delivery time; the cursor and history are scoped to environment and NIP.

KSeF remains the source of the full invoice XML: the Worker downloads it on request, and the notification consumer receives only the fields needed for the summary.

Source is a local plan; verify against `worker/migrations/` and `worker/src/store.ts` before relying on field names.

<!-- kk:citations:start -->
# Citations

[1] [KSEF-WORKER-PLAN.local.md](../../../../KSEF-WORKER-PLAN.local.md)
<!-- kk:citations:end -->
