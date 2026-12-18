---
type: map
title: Deployment wizard is a separate Worker with its own config
description: >-
  Wizard Worker on workers.dev takes a user-created Cloudflare API token,
  deploys the release from KV, and updates deployed Workers in place.
tags:
  - deployment
  - provisioner
  - cloudflare
kk_schema_version: 3
kk_id: map-deployment-wizard-worker
kk_derived_from:
  - README.md
  - 'f6901497-26a5-4bc7-872e-4428fda1cfce:map:0'
kk_relates_to:
  - map-ksef-worker-overview
kk_depends_on: []
kk_confidence: high
---
The deployment wizard is a separate Worker (`worker/wrangler.provisioner.jsonc`, source in `worker/src/provision/`) served at `ksef-deployment-wizard.keledones.workers.dev`, so it needs no custom domain or Cloudflare OAuth client. The user creates a Cloudflare API token from a prefilled link and pastes it into the setup widget (`ksef_connect` on the wizard's own MCP endpoint) or the wizard page; the token is used once and never stored.

It deploys the user's Worker, D1 and KV from the Worker release stored in the wizard's KV namespace `ksef-releases` (key `worker-v<version>/ksef-worker.json`, checked against `KSEF_RELEASE_SHA256`). `/update?worker=` updates an existing Worker in place: same name and address, existing bindings and secrets kept, new D1 migrations applied. `/api/release` reports the current release version, which deployed Workers compare against to offer an update.

<!-- kk:related:start -->
# Related

- Related: [map-ksef-worker-overview](../worker/map-ksef-worker-overview.md)
<!-- kk:related:end -->

<!-- kk:citations:start -->
# Citations

[1] [README.md](../../../../README.md)
[2] f6901497-26a5-4bc7-872e-4428fda1cfce:map:0
<!-- kk:citations:end -->
