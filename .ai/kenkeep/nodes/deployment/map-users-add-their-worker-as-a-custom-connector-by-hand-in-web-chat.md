---
type: map
title: Users add their Worker as a custom connector by hand in web chat
description: >-
  Web ChatGPT and Claude cannot register a per-user MCP server from a plugin,
  widget or agent; the user adds it in settings.
tags:
  - connectors
  - chatgpt
  - claude
  - onboarding
kk_schema_version: 3
kk_id: map-users-add-their-worker-as-a-custom-connector-by-hand-in-web-chat
kk_derived_from:
  - 'f6901497-26a5-4bc7-872e-4428fda1cfce:map:3'
kk_relates_to:
  - map-ksef-worker-overview
  - map-deployment-wizard-worker
kk_depends_on: []
kk_confidence: high
---
Each Worker has its own address, so the published plugin cannot ship it. In web and mobile ChatGPT and Claude, the user adds the Worker's `/mcp` address as a custom connector with OAuth in settings, then signs in with the owner access code on the Worker's page. Widgets and agents there cannot add connectors, and an uploaded plugin archive or a ChatGPT Plugin Creator plugin runs its MCP server only in the desktop app. The setup widget therefore shows host-specific steps with screenshots after deploy; Claude Code and Codex can register the Worker with a command instead.

<!-- kk:related:start -->
# Related

- Related: [map-ksef-worker-overview](../worker/map-ksef-worker-overview.md)
- Related: [map-deployment-wizard-worker](map-deployment-wizard-worker.md)
<!-- kk:related:end -->

<!-- kk:citations:start -->
# Citations

[1] f6901497-26a5-4bc7-872e-4428fda1cfce:map:3
<!-- kk:citations:end -->
