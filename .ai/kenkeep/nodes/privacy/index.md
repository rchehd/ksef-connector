# kenkeep Index: privacy

↑ Parent: [kenkeep](../index.md)

> kenkeep navigation: the injected body above is the root index node, the top-level catalog of branches and root-level leaves. Do not expect the whole knowledge base here; descend on demand. Read the root index node, pick one or more branches whose intent and tags match your task (several branches can be relevant), and read those branch `index.md` nodes. Descend further only where the task needs it, opening only the leaves you have confirmed are relevant. Follow each leaf's `relates_to` and `depends_on` cross edges to reach related leaves in other branches. You decide how deep to go per branch.

> This index only orients you; leaves hold the durable guidance. Open at least one relevant leaf before acting.

## Subfolders
_None._

## Conventions (how we build)
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](practice-credentials-direct-to-worker-route.md) to learn about: Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status #security #credentials #widgets
- Open [**Hide the user's data in every guide screenshot**](practice-hide-the-user-s-data-in-every-guide-screenshot.md) to learn about: Screenshots for guides are cropped or blurred so no account names, chats, codes or other personal data are visible. #screenshots #privacy #docs
- Open [**Keep client invoice data out of the publisher's infrastructure**](practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure.md) to learn about: Each client runs their own Worker in their own Cloudflare account; no shared proxy or shared bot ever relays client invoices. #byo #privacy #gdpr #architecture

## Components (what exists)
_None yet._

## By topic

### #privacy
- Open [**Log only technical fields in Workers Logs**](../worker/practice-log-technical-fields-only.md) — Logs carry time, operation, duration, error code and request id, never invoice or credential data
- Open [**Hide the user's data in every guide screenshot**](practice-hide-the-user-s-data-in-every-guide-screenshot.md) — Screenshots for guides are cropped or blurred so no account names, chats, codes or other personal data are visible.
- Open [**Keep client invoice data out of the publisher's infrastructure**](practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure.md) — Each client runs their own Worker in their own Cloudflare account; no shared proxy or shared bot ever relays client invoices.
### #architecture
- Open [**KSeF Connector is a read-only MCP Worker per user**](../worker/map-ksef-worker-overview.md) — TypeScript Cloudflare Worker exposing read-only KSeF 2.0 over MCP, with Sunpeak widgets
- Open [**Keep client invoice data out of the publisher's infrastructure**](practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure.md) — Each client runs their own Worker in their own Cloudflare account; no shared proxy or shared bot ever relays client invoices.
### #byo
- Open [**Keep client invoice data out of the publisher's infrastructure**](practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure.md) — Each client runs their own Worker in their own Cloudflare account; no shared proxy or shared bot ever relays client invoices.
### #credentials
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](practice-credentials-direct-to-worker-route.md) — Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status
### #docs
- Open [**Hide the user's data in every guide screenshot**](practice-hide-the-user-s-data-in-every-guide-screenshot.md) — Screenshots for guides are cropped or blurred so no account names, chats, codes or other personal data are visible.
### #gdpr
- Open [**Keep client invoice data out of the publisher's infrastructure**](practice-keep-client-invoice-data-out-of-the-publisher-s-infrastructure.md) — Each client runs their own Worker in their own Cloudflare account; no shared proxy or shared bot ever relays client invoices.
### #screenshots
- Open [**Hide the user's data in every guide screenshot**](practice-hide-the-user-s-data-in-every-guide-screenshot.md) — Screenshots for guides are cropped or blurred so no account names, chats, codes or other personal data are visible.
### #security
- Open [**Where the Worker keeps secrets, sync state and invoice data**](../worker/map-ksef-data-storage.md) — Worker Secrets hold CREDENTIAL_KEY; D1 holds the encrypted credential, encrypted invoice XML cache, sync cursor and delivery history
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](practice-credentials-direct-to-worker-route.md) — Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status
### #widgets
- Open [**Send KSeF credentials only to the Worker's HTTPS route**](practice-credentials-direct-to-worker-route.md) — Settings form posts credentials straight to the owner's Worker; MCP exposes only validation status
- Open [**Build every widget for phone, tablet and desktop**](../widgets/practice-build-every-widget-for-phone-tablet-and-desktop.md) — Many users connect and read invoices from a phone, so widgets must lay out at phone, tablet and desktop widths in light and dark themes.
- Open [**Style widgets with Bootstrap and the Keledones palette**](../widgets/practice-style-widgets-with-bootstrap-and-the-keledones-palette.md) — Widgets use plain Bootstrap 5 classes; widgets/sunpeak/keledones.css maps the Keledones ink blue and seal gold onto Bootstrap variables.