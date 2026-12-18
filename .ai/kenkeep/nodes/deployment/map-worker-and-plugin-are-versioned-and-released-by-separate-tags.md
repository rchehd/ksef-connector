---
type: map
title: Worker and plugin are versioned and released by separate tags
description: >-
  worker-v<version> releases the Worker and redeploys the wizard; v<version>
  publishes the plugin through a PR to the Keledones marketplace.
tags:
  - ci
  - release
  - marketplace
kk_schema_version: 3
kk_id: map-worker-and-plugin-are-versioned-and-released-by-separate-tags
kk_derived_from:
  - 'f6901497-26a5-4bc7-872e-4428fda1cfce:map:1'
kk_relates_to:
  - map-deployment-wizard-worker
  - map-codex-plugin-package
kk_depends_on: []
kk_confidence: high
---
The Worker version lives in `worker/package.json`; the plugin version lives in both plugin manifests under `plugins/ksef-cloud/`. A `worker-v<version>` tag makes CI verify the Worker, publish the release asset, upload it to the wizard's KV and redeploy the wizard. A `v<version>` tag makes CI copy the plugin into the marketplace repository `rchehd/keledones-accounting` with a local source and open a PR there; merging that PR releases it from the marketplace. A Worker fix therefore needs no plugin version bump.

<!-- kk:related:start -->
# Related

- Related: [map-deployment-wizard-worker](map-deployment-wizard-worker.md)
- Related: [map-codex-plugin-package](map-codex-plugin-package.md)
<!-- kk:related:end -->

<!-- kk:citations:start -->
# Citations

[1] f6901497-26a5-4bc7-872e-4428fda1cfce:map:1
<!-- kk:citations:end -->
