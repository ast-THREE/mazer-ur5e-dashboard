# Commerce dashboard verification inventory

The revised acceptance criteria use the supplied fictional Alder & Loom fixture,
retain Mazer/Bootstrap and its MIT attribution, replace robotics content, and
publish an ordinary commit to the existing separate fork.

| Claim / control | Functional check | Visual evidence |
|---|---|---|
| Fictional dataset and joined records | 342 orders, 251 customer records, 16 products; valid ID references | Overview and data-definitions modal |
| Cash / refunds | Paid less issued refunds in integer paise; returned, void-cancelled and refund-pending paths | Detail payment breakdowns |
| Date cohort | All 90 days → last 30 → last 7; snapshot rather than host clock; returning customers use earlier history | Period label, cards and chart |
| Chart modes | Net cash → orders → net cash; accessible data table conserves totals | Both measures and expanded chart data |
| Fulfilment | All six statuses; status chips filter the order log | Status strip and representative order details |
| Orders | Combined search/channel/status/payment filters, reset, sorting and pagination | Dense and empty table states |
| Exports | CSV contains the full filtered cohort beyond page one; JSON matches the fixture | Download feedback and files |
| Inventory | Four low, one out; all/attention/low/out filters; unchanged by date cohort | Inventory watch |
| Themes / keyboard | Persisted themes, focus trap/return, modal focus and keyboard scrolling | Desktop/mobile light/dark and focused download |
| Data lifecycle | Loading, HTTP/schema failure, retry, empty data and reload preserving choices | Error and empty states |
| Responsive accessibility | 1440/768/390/320 widths; no page overflow; initial and modal axe checks in both themes | Screenshots and browser assertions |
| Reproduction | Clean clone, npm ci, build, model/browser checks, fixture regeneration | Verification record and CI |

Exploration includes stock alerts after a date change, unpaid shipped COD,
returned-but-not-yet-refunded orders, no results after pagination, storage denial,
and subpath static hosting. The interface is a read-only fictional snapshot.
