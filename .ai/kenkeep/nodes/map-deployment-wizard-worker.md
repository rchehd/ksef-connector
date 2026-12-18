---
type: map
title: Deployment wizard is a separate Worker with its own config
description: >-
  Provisioner Worker in wrangler.provisioner.jsonc creates a user's Worker, D1
  and KV via Cloudflare OAuth
tags:
  - deployment
  - provisioner
  - cloudflare
kk_schema_version: 3
kk_id: map-deployment-wizard-worker
kk_derived_from:
  - README.md
kk_relates_to: []
kk_depends_on: []
kk_confidence: high
---
The deployment wizard is a separate Worker defined in `worker/wrangler.provisioner.jsonc` (source under `worker/src/provision/`). It creates the user's Worker, D1 and KV in the Cloudflare account they select. It needs a verified domain and a public Cloudflare OAuth client using authorization code with S256 PKCE; the wizard's HTTPS `/callback` URL must be registered with Cloudflare.

Wizard Worker variables: `PROVISIONER_ORIGIN` (HTTPS origin, no trailing slash), `CF_OAUTH_CLIENT_ID`, `CF_OAUTH_SCOPES` (`account:read workers_scripts:write d1:write workers_kv:write`), `KSEF_RELEASE_URL` (versioned GitHub release URL for `ksef-worker.json`) and `KSEF_RELEASE_SHA256` (from the release checksum file). CI checks the bundle and publishes it on a matching `v<version>` tag.

<!-- kk:citations:start -->
# Citations

[1] [README.md](../../../README.md)
<!-- kk:citations:end -->
