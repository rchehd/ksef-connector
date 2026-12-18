---
type: map
title: License keys come from the shared keledones-license Worker
description: >-
  Wizard checks or issues keys through the LICENSES service binding; client
  Workers accept only Ed25519-signed answers via a pinned wizard address and
  block KSeF after grace
tags:
  - licensing
  - deployment
  - worker
  - provisioner
kk_schema_version: 3
kk_id: map-license-keys-come-from-the-shared-keledones-license-worker
kk_derived_from:
  - 'f6901497-26a5-4bc7-872e-4428fda1cfce:map:0'
kk_relates_to:
  - map-deployment-wizard-worker
  - map-ksef-worker-overview
kk_depends_on: []
kk_confidence: high
---
License keys live in the separate private repo `rchehd/keledones-license`: one Worker for every Keledones plugin, with a `products` table and keys bound to a product (`ksef_…`). It exposes the `LicenseService` RPC entrypoint (`check`, `account`, `demo`) and an owner-only admin MCP connector.

The deployment wizard reaches it through the `LICENSES` service binding in `worker/wrangler.provisioner.jsonc` (logic in `worker/src/provision/license.ts`). Deploy checks the entered key or issues a 30-day trial per Cloudflare account before creating anything, and stores `LICENSE_KEY` (secret) and `KSEF_ACCOUNT_ID` in the client Worker. Update requires an active license for the account, an entered key, or an unused trial. Without the binding the wizard deploys unlicensed, which keeps local tests working.

The client Worker (`worker/src/license.ts`) checks once a day through the wizard's `POST /api/license` (key and account ID only; by account ID alone when it has no key), caches the result in D1 `license_state`, warns 7 days before expiry, allows 7 days of grace and then `requireLicense` makes `activeConnection` and credential saves fail with `license_blocked`. A key entered in the settings widget is sealed in D1 and wins over `LICENSE_KEY`. Licensing is off only in mock mode; a Worker missing the wizard address or account ID is blocked.

Every `check`/`account` answer carries an Ed25519 `token` (`v1.<base64url JSON>.<signature>`) signed with the service's `SIGNING_KEY`; the client Worker uses only the verified payload, requires the product and its own account ID, and ignores unsigned, altered or older answers (`issued_at`). With no verified answer for 3 days after the first attempt the Worker is blocked (`unverified`).

Release builds pin the wizard origin from the `KSEF_WIZARD_URL` repository variable and the license public key from `KSEF_LICENSE_PUBLIC_KEY` (`worker/scripts/worker-release.mjs` passes both to wrangler `--define`, read in `worker/src/wizard.ts`), so the Worker's own `KSEF_WIZARD_URL` setting cannot redirect license checks; tag builds fail without either variable. A new key pair needs a new release of every plugin. A changed address reaches Workers only with their next update.

When changing this, deploy `keledones-license` before a wizard that binds to it: the wizard deploy needs the bound Worker to exist.

<!-- kk:related:start -->
# Related

- Related: [map-deployment-wizard-worker](map-deployment-wizard-worker.md)
- Related: [map-ksef-worker-overview](../worker/map-ksef-worker-overview.md)
<!-- kk:related:end -->

<!-- kk:citations:start -->
# Citations

[1] f6901497-26a5-4bc7-872e-4428fda1cfce:map:0
<!-- kk:citations:end -->
