---
schema_version: 3
nodes_hash: 'sha256:f51aad0037dc5bfdbafe72a13400e56d1a1ca6c64f93ca290c362aae2b132bbe'
node_count: 19
---
# kenkeep Graph

Total nodes: 19

## map-codex-plugin-package

- **kind:** map
- **title:** Codex plugin package is generated into worker/plugin-dist
- **path:** deployment/map-codex-plugin-package.md
- **tags:** plugin, codex, build
- **derived_from:** README.md

## map-deployment-wizard-worker

- **kind:** map
- **title:** Deployment wizard is a separate Worker with its own config
- **path:** deployment/map-deployment-wizard-worker.md
- **tags:** deployment, provisioner, cloudflare
- **relates_to:** map-ksef-worker-overview
- **derived_from:** README.md, f6901497-26a5-4bc7-872e-4428fda1cfce:map:0

## map-invoice-alerts-start-at-the-first-scheduled-poll

- **kind:** map
- **title:** Invoice alerts start at the first scheduled poll
- **path:** worker/map-invoice-alerts-start-at-the-first-scheduled-poll.md
- **tags:** notifications, alerts, d1
- **relates_to:** map-ksef-data-storage, map-ksef-language-setting
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:map:2

## map-invoice-payment-marks-are-stored-only-in-the-worker

- **kind:** map
- **title:** Invoice payment marks are stored only in the Worker
- **path:** worker/map-invoice-payment-marks-are-stored-only-in-the-worker.md
- **tags:** payments, d1, mcp, widgets
- **relates_to:** map-ksef-worker-overview, map-ksef-data-storage
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:map:0

## map-ksef-data-storage

- **kind:** map
- **title:** Where the Worker keeps secrets, sync state and invoice data
- **path:** worker/map-ksef-data-storage.md
- **tags:** storage, d1, security, encryption
- **relates_to:** practice-log-technical-fields-only, practice-credentials-direct-to-worker-route
- **derived_from:** KSEF-WORKER-PLAN.local.md, f6901497-26a5-4bc7-872e-4428fda1cfce:map:0

## map-ksef-language-setting

- **kind:** map
- **title:** KSeF settings language: Automatic, en, pl, uk, ru
- **path:** worker/map-ksef-language-setting.md
- **tags:** i18n, settings, notifications
- **derived_from:** README.md

## map-ksef-worker-overview

- **kind:** map
- **title:** KSeF Connector is a read-only MCP Worker per user
- **path:** worker/map-ksef-worker-overview.md
- **tags:** architecture, worker, mcp
- **derived_from:** README.md

## map-license-keys-come-from-the-shared-keledones-license-worker

- **kind:** map
- **title:** License keys come from the shared keledones-license Worker
- **path:** deployment/map-license-keys-come-from-the-shared-keledones-license-worker.md
- **tags:** licensing, deployment, worker, provisioner
- **relates_to:** map-deployment-wizard-worker, map-ksef-worker-overview
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:map:0

## map-users-add-their-worker-as-a-custom-connector-by-hand-in-web-chat

- **kind:** map
- **title:** Users add their Worker as a custom connector by hand in web chat
- **path:** deployment/map-users-add-their-worker-as-a-custom-connector-by-hand-in-web-chat.md
- **tags:** connectors, chatgpt, claude, onboarding
- **relates_to:** map-ksef-worker-overview, map-deployment-wizard-worker
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:map:3

## map-worker-and-plugin-are-versioned-and-released-by-separate-tags

- **kind:** map
- **title:** Worker and plugin are versioned and released by separate tags
- **path:** deployment/map-worker-and-plugin-are-versioned-and-released-by-separate-tags.md
- **tags:** ci, release, marketplace
- **relates_to:** map-deployment-wizard-worker, map-codex-plugin-package
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:map:1

## practice-build-every-widget-for-phone-tablet-and-desktop

- **kind:** practice
- **title:** Build every widget for phone, tablet and desktop
- **path:** widgets/practice-build-every-widget-for-phone-tablet-and-desktop.md
- **tags:** widgets, responsive, mobile
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:practice:2

## practice-credentials-direct-to-worker-route

- **kind:** practice
- **title:** Send KSeF credentials only to the Worker's HTTPS route
- **path:** privacy/practice-credentials-direct-to-worker-route.md
- **tags:** security, credentials, widgets
- **derived_from:** KSEF-WORKER-PLAN.local.md

## practice-design-user-setup-for-non-technical-accountants-in-web-chat

- **kind:** practice
- **title:** Design user setup for non-technical accountants in web chat
- **path:** widgets/practice-design-user-setup-for-non-technical-accountants-in-web-chat.md
- **tags:** ux, accountants, onboarding
- **relates_to:** map-ksef-worker-overview
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:practice:1

## practice-hide-the-user-s-data-in-every-guide-screenshot

- **kind:** practice
- **title:** Hide the user's data in every guide screenshot
- **path:** privacy/practice-hide-the-user-s-data-in-every-guide-screenshot.md
- **tags:** screenshots, privacy, docs
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:practice:4

## practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure

- **kind:** practice
- **title:** Keep client invoice data out of the publisher's infrastructure
- **path:** privacy/practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure.md
- **tags:** byo, privacy, gdpr, architecture
- **relates_to:** map-ksef-worker-overview, map-ksef-data-storage
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:practice:0

## practice-log-technical-fields-only

- **kind:** practice
- **title:** Log only technical fields in Workers Logs
- **path:** worker/practice-log-technical-fields-only.md
- **tags:** logging, privacy, worker
- **derived_from:** KSEF-WORKER-PLAN.local.md

## practice-run-kk-curate-before-every-push

- **kind:** practice
- **title:** Run kk-curate before every push
- **path:** worker/practice-run-kk-curate-before-every-push.md
- **tags:** workflow, kenkeep, git
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:practice:0

## practice-style-widgets-with-bootstrap-and-the-keledones-palette

- **kind:** practice
- **title:** Style widgets with Bootstrap and the Keledones palette
- **path:** widgets/practice-style-widgets-with-bootstrap-and-the-keledones-palette.md
- **tags:** widgets, styling, bootstrap
- **derived_from:** f6901497-26a5-4bc7-872e-4428fda1cfce:practice:3

## practice-verify-worker-locally

- **kind:** practice
- **title:** Verify the Worker with local D1 and a fictional KSeF server
- **path:** worker/practice-verify-worker-locally.md
- **tags:** testing, workflow, worker
- **derived_from:** README.md
