---
type: practice
title: Send KSeF credentials only to the Worker's HTTPS route
description: >-
  Settings form posts credentials straight to the owner's Worker; MCP exposes
  only validation status
tags:
  - security
  - credentials
  - widgets
kk_schema_version: 3
kk_id: practice-credentials-direct-to-worker-route
kk_derived_from:
  - KSEF-WORKER-PLAN.local.md
kk_relates_to: []
kk_depends_on: []
kk_confidence: medium
---
The settings form submits credentials (token, or certificate `.crt`/`.key` plus password) directly to an HTTPS route of the user's own Worker, not through MCP. Changes require an authorized owner session; the MCP client uses separate authorization, and through MCP the widget receives only the validation status.

New credentials are validated (including invoice read access) before activation; if validation fails, the existing connection keeps working.

<!-- kk:citations:start -->
# Citations

[1] [KSEF-WORKER-PLAN.local.md](../../../../KSEF-WORKER-PLAN.local.md)
<!-- kk:citations:end -->
