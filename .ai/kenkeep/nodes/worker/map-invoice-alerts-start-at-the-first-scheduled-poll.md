---
type: map
title: Invoice alerts start at the first scheduled poll
description: >-
  Alert state per scope is waiting, active or paused; the first
  ksef_poll_incoming starts tracking, an owner pause holds.
tags:
  - notifications
  - alerts
  - d1
kk_schema_version: 3
kk_id: map-invoice-alerts-start-at-the-first-scheduled-poll
kk_derived_from:
  - 'f6901497-26a5-4bc7-872e-4428fda1cfce:map:2'
kk_relates_to:
  - map-ksef-data-storage
  - map-ksef-language-setting
kk_depends_on: []
kk_confidence: high
---
Alerts have three states, derived from `notification_contexts`: waiting (no row, or `enabled = 0` with `enabled_at` NULL), active (`enabled = 1`), paused (`enabled = 0` with `enabled_at` holding the pause time). The Worker has no cron: a scheduled agent (Dot, Claude schedules) calls `ksef_poll_incoming`. The first call on a waiting scope starts tracking from that moment and returns `started: true`; a paused scope returns `paused: true`. Disconnect returns the scope to waiting. Delivery is confirmed with `ksef_record_notification`, which feeds the notification history.

<!-- kk:related:start -->
# Related

- Related: [map-ksef-data-storage](map-ksef-data-storage.md)
- Related: [map-ksef-language-setting](map-ksef-language-setting.md)
<!-- kk:related:end -->

<!-- kk:citations:start -->
# Citations

[1] f6901497-26a5-4bc7-872e-4428fda1cfce:map:2
<!-- kk:citations:end -->
