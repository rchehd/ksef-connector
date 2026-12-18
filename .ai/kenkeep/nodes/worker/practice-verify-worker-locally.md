---
type: practice
title: Verify the Worker with local D1 and a fictional KSeF server
description: Run the worker npm scripts from the repo root; tests never touch real KSeF
tags:
  - testing
  - workflow
  - worker
kk_schema_version: 3
kk_id: practice-verify-worker-locally
kk_derived_from:
  - README.md
kk_relates_to: []
kk_depends_on: []
kk_confidence: high
---
Requires Node.js 24+ and OpenSSL; run from the repository root. Install with `npm ci --prefix worker` and `npm ci --prefix widgets/sunpeak`, plus `npm --prefix widgets/sunpeak exec -- playwright install --only-shell chromium`.

Verify with `npm --prefix worker run` scripts: `lint:ts`, `check`, `test`, `test:widgets`, `verify:bundle`, `package:worker`. Tests use local D1 and a fictional KSeF server. `verify:bundle` builds the widgets and writes the bundled Worker to `worker/dist/` without deploying.

`preview:widgets` opens a local Sunpeak preview with fictional invoices, language settings and a mock owner access code. The simulation fixtures in `widgets/sunpeak/tests/simulations` are development sources and are excluded from the Worker release bundle.

<!-- kk:citations:start -->
# Citations

[1] [README.md](../../../../README.md)
<!-- kk:citations:end -->
