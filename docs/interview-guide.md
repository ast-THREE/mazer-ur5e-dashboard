# Interview guide — Alder & Loom Merchant Desk

## Explain the adaptation in one minute

“I adapted the official Mazer Bootstrap 5 dashboard into a merchant operations
viewer for Alder & Loom, a fictional home and desk goods store. I retained
Mazer's Sass, layout, sidebar, fonts and Bootstrap components. I bound the
interface to the supplied JSON rather than hardcoding cards. The model joins
orders to customers and products, calculates cash in integer paise, and keeps
fulfilment separate from payment. Date filters use the fixture's snapshot so
reviewers always see reproducible results. The browser checks cover the
production build at desktop and mobile widths, including refunds, status
paths, exports, keyboard navigation, themes and error states.”

## Follow one order from file to screen

1. `fetch()` requests `commerce-data.json` relative to the deployment base.
   HTTP/schema failures hide stale results and offer retry.
2. `validateData()` checks version 2, synthetic metadata, supported INR/IST
   snapshot boundaries, unique IDs, joins, money arithmetic and timeline/status
   consistency before any order is rendered.
3. The controller builds customer/product Maps. Each table row resolves its
   customer's name/city; details resolve each product name while keeping the
   historical line-item price.
4. The reporting period selects orders by `createdAt`, using `source.asOf` as
   its exclusive end boundary. The same cohort feeds the cards, chart, channels
   and product ranking. Table filters and pagination are additional local state.
5. A detail modal shows subtotal minus discount plus shipping equals total;
   paid minus issued refund equals net cash. It then shows the actual ordered
   timeline. No status is inferred merely from whether the order was paid.
6. Export reads all filtered orders, not the current page, and formats paise as
   two-decimal INR values in a quoted UTF-8 CSV.

## Numbers worth explaining

- Paid **₹6,11,314.35** less issued refunds **₹37,324.00** gives
  **₹5,73,990.35** net cash. Do not call this profit or accounting revenue.
- **342 orders** include **288 delivered**, **20 returned**, **14 cancelled**,
  **12 shipped**, **6 processing** and **2 awaiting payment**. The last three
  groups make **20 open orders**.
- **24 orders** have issued refunds: 19 returned orders and 5 cancellations.
  One returned order (`AL-26289`) is still awaiting its **₹1,048.10** refund;
  that cash remains included until issued. Nine cancellations were uncharged.
- **73 returning customers** had an earlier order in the fixture. The selected
  cohort can include their second order even if their first falls before it.
  That is why the last seven days have **9 returning customers** among 29
  distinct customers, rather than counting only repeated IDs inside seven days.
- **4 low-stock products** have positive stock at/below their reorder point.
  The glass carafe has **0** and belongs to the separate out-of-stock group.
- The business, customers and transactions are fictional. Those figures are
  sample-data results, not evidence about a real retailer.

## Design decisions and trade-offs

| Decision | Reason | Boundary / next step |
|---|---|---|
| Retain Mazer/Bootstrap instead of replacing the framework | Demonstrates practical adaptation and uses an established grid, Sass and component system | An application much larger than this viewer could benefit from typed component boundaries |
| Use the supplied JSON and deterministic generator | Separates real external data binding from backend setup; the sample is repeatable | The snapshot never becomes live simply because Reload is clicked |
| Keep integer paise through all calculations | Avoids accumulating floating-point currency rounding errors | Format to INR only at display/export boundaries; validate safe integer inputs |
| Join by IDs with Maps | Avoids duplicating customer/product facts into orders; missing references fail clearly | A production API should publish a versioned typed schema |
| Separate payment and fulfilment | COD can be shipped but unpaid; a return can precede its refund | Never equate “returned” with “cash already refunded” |
| Filter order-date cohorts, value them at the snapshot | Every section reconciles to the same selected orders | This is not a ledger of cash movements by capture/refund date; that needs event amounts and separate accounting semantics |
| Use `source.asOf`, with an exclusive end | The last seven days consistently mean 4–10 December even on a future machine clock | Current contract supports INR and Asia/Kolkata; another timezone/currency needs deliberate contract work |
| Include earlier history when counting returning customers | A customer does not become new again when the date filter changes | Earlier means an earlier order in this supplied fixture, not unseen lifetime history |
| Keep inventory separate from the date cohort | Stock on hand is a current snapshot, not historical period sales | Reconstructing inventory would require receipts, adjustments and a stock ledger |
| Rank products by units rather than invented net revenue | Order discounts/refunds are not allocated by line in the fixture | Explicitly exclude returned/cancelled orders; pending/processing/shipped units remain included |
| Offer exact chart data as HTML | Canvas alone does not provide accessible numeric values | Chart and table must use the same bucket series |
| Keep table filters independent of cards | Lets a merchant investigate while retaining the period's summary context | State the scope in the UI and export the same filtered set |
| Use a scrollable order table on mobile | Retains readable customer/status/payment/amount columns | Provide a visible scroll hint and a labeled keyboard-focusable region |
| Retain reviewed focus and theme behavior | Mobile navigation and Bootstrap modals need proper focus restoration and keyboard scrolling | Test normal and keyboard-focused controls, not only the initial screen |

## Explain the verification strategy

The model tests reconcile known fixture totals, exercise refund/void/pending
paths, verify historical prices and ID joins, check date boundaries and returning
history, conserve chart/channel totals, test stock thresholds, reject malformed
records and protect exported text.

The browser tests exercise actual controls on production output. They cover
six status paths, the pending refund and unpaid shipped COD cases, filters,
pagination, exports, reload/retry/empty states, date filters with a future browser
clock, both themes and keyboard navigation. Axe scans include both modals and
the JSON download control while keyboard-focused. Visual inspection separately
checks readability, layout, overlap and overflow at desktop and mobile widths.

A clean checkout verifies that no uncommitted file or local data path is needed.
An independent reviewer then checks the submission and affected checks are
repeated after fixes. The verification document records that review's outcome.

## What would change for a real integration

Use an authenticated backend and a versioned API, server-side permissions,
transaction-level amounts, pagination/filtering contracts, freshness indicators,
observability and deliberate mutation acknowledgments. Personal/contact data
would need appropriate access controls. This assessment deliberately stays a
read-only viewer of fictional records and makes no live business claims.
