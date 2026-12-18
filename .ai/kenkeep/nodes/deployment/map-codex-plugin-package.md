---
type: map
title: Codex plugin package is generated into worker/plugin-dist
description: >-
  build:plugin emits worker/plugin-dist/ksef-cloud/; lint:plugin checks it
  against Agent Plugins schemas
tags:
  - plugin
  - codex
  - build
kk_schema_version: 3
kk_id: map-codex-plugin-package
kk_derived_from:
  - README.md
kk_relates_to: []
kk_depends_on: []
kk_confidence: high
---
`npm --prefix worker run build:plugin` generates the package in `worker/plugin-dist/ksef-cloud/`; `lint:plugin` checks the generated files against the Agent Plugins schemas and enforces the KSeF endpoint rules. The default endpoint is the loopback mock; for a deployed Worker pass its HTTPS endpoint: `npm --prefix worker run build:plugin -- https://your-worker.example/mcp`.

When changing this, run `lint:plugin` after `build:plugin`.

<!-- kk:citations:start -->
# Citations

[1] [README.md](../../../../README.md)
<!-- kk:citations:end -->
