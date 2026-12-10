# Dashboard verification inventory

The acceptance criteria are a working customization of the official Mazer
Bootstrap 5 source, external JSON binding, consistent responsive UI, an
independent GitHub fork, clear commits, and reproducible documentation.

| Claim / control | Functional check | Visual state / evidence |
|---|---|---|
| Recorded, traceable metrics | Independently recompute 3 scenarios, 4 completed orders, 9 placements, mean error | Desktop initial viewport and Sources modal |
| Scenario selection | Nominal → shifted → split → nominal; chart, accessible table and measurements change together | All chart states, expanded chart data |
| Order log | Search product/reason, combine scenario/status filters, sort both ways, paginate and reset | Dense table and no-results state |
| Attempt identity | Completed order and replay rejection stay separate; details use only the selected attempt | Completed and rejected details modals |
| Export | Download current filtered set, including rows beyond current page; proper CSV escaping | Success feedback and downloaded file |
| Bootstrap modals | Open, scroll, close by button and Escape; restore focus | Sources and order details, in both themes; modal axe scans, keyboard-focused download button and keyboard-scrolling region |
| Responsive sidebar | Open, trap Tab, close by button/backdrop/Escape, follow link, resize to desktop | 390px and 320px navigation states |
| Themes | Light → dark → light, persist on reload, readable chart labels | Desktop and mobile, both themes |
| Data lifecycle | Loading, fetch failure, malformed schema, retry, empty dataset, reload | Error and empty states |
| Accessibility and fit | Labeled controls, keyboard path, axe scan, no page overflow | 1440px, 768px, 390px and 320px |
| Reproduction | Clone elsewhere, npm ci, tests, production build, production browser tests | Clean-checkout command record |

Exploratory checks include rapidly changing scenario/filter combinations, empty
search results after pagination, a failed reload followed by retry, mobile
navigation followed by a modal, storage denial, and non-root static hosting.
