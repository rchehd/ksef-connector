---
type: map
title: Invoice payment marks are stored only in the Worker
description: >-
  ksef_mark_paid and ksef_unmark_paid keep paid marks in D1 table payment_marks;
  KSeF is never written
tags:
  - payments
  - d1
  - mcp
  - widgets
kk_schema_version: 3
kk_id: map-invoice-payment-marks-are-stored-only-in-the-worker
kk_derived_from:
  - 'f6901497-26a5-4bc7-872e-4428fda1cfce:map:0'
kk_relates_to:
  - map-ksef-worker-overview
  - map-ksef-data-storage
kk_depends_on: []
kk_confidence: high
---
Payment marks are the only data the Worker writes about invoices, and they never leave the Worker's D1. Table `payment_marks` (migration `0004_payment_marks.sql`) keys marks by scope (environment and NIP) and KSeF number, with the paid date and an optional note sealed by `sealText` (additional data `<scope>:<ksef number>:note`). Marks survive disconnecting the credential.

`worker/src/service.ts` computes `payment` for `getInvoice`: paid according to the invoice when FA(3) `Platnosc/Zaplacono` is `1` (date from `DataZaplaty`), otherwise paid from a manual mark, otherwise overdue when a due date is before today in Europe/Warsaw, otherwise unpaid. `ksef_mark_paid` refuses invoices already paid according to their data (`paid_in_invoice`). `ksef_list_invoices` adds `payment` only to manually marked rows, because KSeF list metadata has no due dates.

The invoice widget calls the mark tools through the host, so no owner code is involved: a red not-paid or overdue button marks the invoice, a green paid button asks before removing the mark, and invoice-paid status is not clickable.

<!-- kk:related:start -->
# Related

- Related: [map-ksef-worker-overview](map-ksef-worker-overview.md)
- Related: [map-ksef-data-storage](map-ksef-data-storage.md)
<!-- kk:related:end -->

<!-- kk:citations:start -->
# Citations

[1] f6901497-26a5-4bc7-872e-4428fda1cfce:map:0
<!-- kk:citations:end -->
