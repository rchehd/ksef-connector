# kenkeep Index: worker

↑ Parent: [kenkeep](../index.md)

> kenkeep navigation: the injected body above is the root index node, the top-level catalog of branches and root-level leaves. Do not expect the whole knowledge base here; descend on demand. Read the root index node, pick one or more branches whose intent and tags match your task (several branches can be relevant), and read those branch `index.md` nodes. Descend further only where the task needs it, opening only the leaves you have confirmed are relevant. Follow each leaf's `relates_to` and `depends_on` cross edges to reach related leaves in other branches. You decide how deep to go per branch.

> This index only orients you; leaves hold the durable guidance. Open at least one relevant leaf before acting.

## Subfolders
_None._

## Conventions (how we build)
- Open [**Log only technical fields in Workers Logs**](practice-log-technical-fields-only.md) to learn about: Logs carry time, operation, duration, error code and request id, never invoice or credential data #logging #privacy #worker
- Open [**Run kk-curate before every push**](practice-run-kk-curate-before-every-push.md) to learn about: Before pushing any branch, run /kk-curate and commit the .ai/kenkeep changes on the same branch. #workflow #kenkeep #git
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](practice-verify-worker-locally.md) to learn about: Run the worker npm scripts from the repo root; tests never touch real KSeF #testing #workflow #worker

## Components (what exists)
- Open [**KSeF Connector is a read-only MCP Worker per user**](map-ksef-worker-overview.md) to learn about: TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets #architecture #worker #mcp
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) to learn about: Worker Secrets hold CREDENTIAL_KEY; D1 holds the encrypted credential, encrypted invoice XML cache, sync cursor and delivery history #storage #d1 #security #encryption
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](map-ksef-language-setting.md) to learn about: Automatic follows the client language; scheduled notifications reuse the last saved client language #i18n #settings #notifications
- Open [**Invoice alerts start at the first scheduled poll**](map-invoice-alerts-start-at-the-first-scheduled-poll.md) to learn about: Alert state per scope is waiting, active or paused; the first ksef_poll_incoming starts tracking, an owner pause holds. #notifications #alerts #d1
- Open [**Invoice payment marks are stored only in the Worker**](map-invoice-payment-marks-are-stored-only-in-the-worker.md) to learn about: ksef_mark_paid and ksef_unmark_paid keep paid marks in D1 table payment_marks; KSeF is never written #payments #d1 #mcp #widgets

## By topic

### #d1
- Open [**Invoice alerts start at the first scheduled poll**](map-invoice-alerts-start-at-the-first-scheduled-poll.md) — Alert state per scope is waiting, active or paused; the first ksef_poll_incoming starts tracking, an owner pause holds.
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) — Worker Secrets hold CREDENTIAL_KEY; D1 holds the encrypted credential, encrypted invoice XML cache, sync cursor and delivery history
- Open [**Invoice payment marks are stored only in the Worker**](map-invoice-payment-marks-are-stored-only-in-the-worker.md) — ksef_mark_paid and ksef_unmark_paid keep paid marks in D1 table payment_marks; KSeF is never written
### #worker
- Open [**KSeF Connector is a read-only MCP Worker per user**](map-ksef-worker-overview.md) — TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets
- Open [**Log only technical fields in Workers Logs**](practice-log-technical-fields-only.md) — Logs carry time, operation, duration, error code and request id, never invoice or credential data
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](practice-verify-worker-locally.md) — Run the worker npm scripts from the repo root; tests never touch real KSeF
### #mcp
- Open [**KSeF Connector is a read-only MCP Worker per user**](map-ksef-worker-overview.md) — TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets
- Open [**Invoice payment marks are stored only in the Worker**](map-invoice-payment-marks-are-stored-only-in-the-worker.md) — ksef_mark_paid and ksef_unmark_paid keep paid marks in D1 table payment_marks; KSeF is never written
### #notifications
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](map-ksef-language-setting.md) — Automatic follows the client language; scheduled notifications reuse the last saved client language
- Open [**Invoice alerts start at the first scheduled poll**](map-invoice-alerts-start-at-the-first-scheduled-poll.md) — Alert state per scope is waiting, active or paused; the first ksef_poll_incoming starts tracking, an owner pause holds.
### #workflow
- Open [**Run kk-curate before every push**](practice-run-kk-curate-before-every-push.md) — Before pushing any branch, run /kk-curate and commit the .ai/kenkeep changes on the same branch.
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](practice-verify-worker-locally.md) — Run the worker npm scripts from the repo root; tests never touch real KSeF
### #alerts
- Open [**Invoice alerts start at the first scheduled poll**](map-invoice-alerts-start-at-the-first-scheduled-poll.md) — Alert state per scope is waiting, active or paused; the first ksef_poll_incoming starts tracking, an owner pause holds.
### #architecture
- Open [**KSeF Connector is a read-only MCP Worker per user**](map-ksef-worker-overview.md) — TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets
- Open [**Keep client invoice data out of the publisher's infrastructure**](../privacy/practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure.md) — Each client runs their own Worker in their own Cloudflare account; no shared proxy or shared bot ever relays client invoices.
### #encryption
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) — Worker Secrets hold CREDENTIAL_KEY; D1 holds the encrypted credential, encrypted invoice XML cache, sync cursor and delivery history
### #git
- Open [**Run kk-curate before every push**](practice-run-kk-curate-before-every-push.md) — Before pushing any branch, run /kk-curate and commit the .ai/kenkeep changes on the same branch.
### #i18n
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](map-ksef-language-setting.md) — Automatic follows the client language; scheduled notifications reuse the last saved client language
### #kenkeep
- Open [**Run kk-curate before every push**](practice-run-kk-curate-before-every-push.md) — Before pushing any branch, run /kk-curate and commit the .ai/kenkeep changes on the same branch.
### #logging
- Open [**Log only technical fields in Workers Logs**](practice-log-technical-fields-only.md) — Logs carry time, operation, duration, error code and request id, never invoice or credential data
### #payments
- Open [**Invoice payment marks are stored only in the Worker**](map-invoice-payment-marks-are-stored-only-in-the-worker.md) — ksef_mark_paid and ksef_unmark_paid keep paid marks in D1 table payment_marks; KSeF is never written
### #privacy
- Open [**Log only technical fields in Workers Logs**](practice-log-technical-fields-only.md) — Logs carry time, operation, duration, error code and request id, never invoice or credential data
- Open [**Hide the user's data in every guide screenshot**](../privacy/practice-hide-the-user-s-data-in-every-guide-screenshot.md) — Screenshots for guides are cropped or blurred so no account names, chats, codes or other personal data are visible.
- Open [**Keep client invoice data out of the publisher's infrastructure**](../privacy/practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure.md) — Each client runs their own Worker in their own Cloudflare account; no shared proxy or shared bot ever relays client invoices.
### #security
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) — Worker Secrets hold CREDENTIAL_KEY; D1 holds the encrypted credential, encrypted invoice XML cache, sync cursor and delivery history
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](../privacy/practice-credentials-direct-to-worker-route.md) — Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status
### #settings
- Open [**KSeF settings language: Automatic, en, pl, uk, ru**](map-ksef-language-setting.md) — Automatic follows the client language; scheduled notifications reuse the last saved client language
### #storage
- Open [**Where the Worker keeps secrets, sync state and invoice data**](map-ksef-data-storage.md) — Worker Secrets hold CREDENTIAL_KEY; D1 holds the encrypted credential, encrypted invoice XML cache, sync cursor and delivery history
### #testing
- Open [**Verify the Worker with local D1 and a fictional KSeF server**](practice-verify-worker-locally.md) — Run the worker npm scripts from the repo root; tests never touch real KSeF
### #widgets
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](../privacy/practice-credentials-direct-to-worker-route.md) — Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status
- Open [**Build every widget for phone, tablet and desktop**](../widgets/practice-build-every-widget-for-phone-tablet-and-desktop.md) — Many users connect and read invoices from a phone, so widgets must lay out at phone, tablet and desktop widths in light and dark themes.
- Open [**Style widgets with Bootstrap and the Keledones palette**](../widgets/practice-style-widgets-with-bootstrap-and-the-keledones-palette.md) — Widgets use plain Bootstrap 5 classes; widgets/sunpeak/keledones.css maps the Keledones ink blue and seal gold onto Bootstrap variables.