# Commerce dashboard verification

Date: **11 December 2026, Asia/Kolkata**. The revised Task 3 acceptance criteria
use the supplied fictional Alder & Loom fixture in the existing separate Mazer
fork, retain upstream MIT attribution, replace the previous domain content, and
publish ordinary commits with reproducible setup.

## Data integrity and calculations

- Preserved the supplied `commerce-data.json` and its deterministic generator.
  Fixture SHA-256: `40a57825e50f8c152a72aa05fa64eae83c5ba6251abb77ade1cd804db71e51d3`.
  Generator SHA-256: `6975213551c1276dc265b3f1abbdd92f0f9741b18f615aeeefd0d9953fc8b20a`.
- Regenerated the fixture with Python **3.14.4** to a temporary file and compared
  it byte for byte: identical.
- Independently computed the aggregate amounts and counts in Python:
  paid **61,131,435 paise**, issued refunds **3,732,400 paise**, net cash
  **57,399,035 paise**, or **₹5,73,990.35**.
- Confirmed **342 orders**, **251 customer records**, **16 products** and
  **73 returning customers** using earlier order history.
- Confirmed all six status groups: pending **2**, processing **6**, shipped
  **12**, delivered **288**, returned **20**, cancelled **14**.
- Confirmed five refunded cancellations, nineteen refunded returns, nine
  uncharged cancellations and one returned order with a pending refund.
- Confirmed **4 positive low-stock** products and **1 out-of-stock** product.
- Mazer's original LICENSE and source history remain intact. The working
  directory remains outside the separate completed assignment checkout.

## Automated checks

Environment: Node **22.22.1**, npm **9.2.0**, Playwright **1.65.2**, headless
Chromium **159.0.8154.6** on Linux. Mobile uses touch/viewport emulation, not a
physical-device claim.

- `npm test`: **12 / 12 passed**.
- `npm run build`: passed.
- `npm run test:e2e`: **26 / 26 passed**, thirteen cases each at desktop
  **1440 × 1000** and mobile **390 × 844**. The mobile navigation case also uses
  **320 × 812**; additional viewport-fit checks cover 320, 768 and 1440 pixels.
- Axe scans: no WCAG 2 A/AA or WCAG 2.1 AA violations detected in the inspected
  initial dashboard, both modals, keyboard-focused download control, and
  HTTP-error/empty-order states, in
  light/dark themes at desktop/mobile widths.
- No uncaught browser page errors in the tested flows.
- Dependency audit: no reported vulnerabilities at installation.
- `git diff --check`: passed.

Coverage includes all order statuses; pending/issued refunds and void
cancellations; unpaid shipped COD; historical item prices; joined customer and
product data; snapshot-anchored period filters under a future browser clock;
cohort/channel/chart reconciliation; returning customer history; stock
thresholds; combined table filters; pagination and sorting; all-filtered CSV
and original-JSON downloads; reload preserving controls; HTTP/schema failures,
retry and empty orders; modal focus return and keyboard scrolling; and theme
persistence. [QA inventory](qa-plan.md) maps the controls to checks.

## Visual and exploratory checks

The screenshot set is regenerated for the commerce workflow. Visual inspection
covers the overview, order table, inventory, channels, product ranking,
representative payment/refund details, both themes, narrow-screen navigation,
and recovery/empty states. Inherited alert styles were corrected after visual
inspection, and four affected browser cases with additional light/dark axe
scans passed.
The order table intentionally scrolls horizontally on small screens. Scrollable
regions are labeled and keyboard-focusable. Initial automated page-width checks
found no page-level horizontal overflow.

## Clean checkout

An independent Git clone of committed candidate `d4b94f23` was created at
`/tmp/alder-loom-clean-d4b94f23`, with no node_modules or uncommitted source.
`npm ci`, all **12 model tests**, the production build and all **26 browser
checks** passed. The documented development server also served the joined
commerce data correctly from that clone. Four affected cases were repeated
successfully after the subsequent error/empty styling improvement.

A separate static HTTP server mounted the build at `/merchant/`; JSON and all
assets loaded without failed requests, with the expected order count and net
cash. Theme switching also worked when localStorage was unavailable.
The published default branch was cloned directly from GitHub to
`/tmp/alder-loom-published-check` at reviewed runtime commit `e84c5d7f`.
`npm ci`, all **12 model tests**, the production build and all **26 browser
checks** passed from that fresh checkout, including the final recovery-state
scans. No external dataset directory is needed.

The first hosted run on the moving `ubuntu-latest` alias failed before browser
tests: its Ubuntu 26.04 image could not install several font dependencies.
The workflow now pins `ubuntu-24.04`, matching Playwright's supported dependency
set. That infrastructure fix does not change application or data behavior.
Hosted CI then passed installation, all **12 model tests**, the production
build, browser installation and all **26 browser checks** on Ubuntu 24.04:
[verification run 48643875646](https://github.com/ast-THREE/mazer-ur5e-dashboard/actions/runs/48643875646).

## Independent review

An independent agent signed off runtime candidate `e84c5d7f` with **no
actionable findings**. It did not modify tracked files. The review covered the
model, controller, styles, documentation, CI and upstream attribution; all
12 model tests; fixture/generator hashes; source totals and statuses; all six
order-detail paths; pending-refund arithmetic; combined filters; complete
20-row returned-order CSV; mobile section links and focus; desktop, tablet,
narrow-screen and dark inventory views; and storage-denied theme fallback.

It independently ran eight recovery-state axe scans: HTTP error and empty
orders, each in light/dark, at desktop and 320px mobile widths. Retry restored
the correct totals. No additional fixes were requested after the scoped alert
styling and regression checks described above.

Review limits: Chromium emulation, not physical devices; the reviewer inspected
the documented clean-clone result rather than repeating that 26-test run.
The implementation checks separately execute the full suite from clean clones.


## Published handoff

- The existing fork's default `main` branch contains the commerce revision.
- Its public description now identifies **Alder & Loom Merchant Desk**, fictional
  e-commerce operations, Mazer/Bootstrap, orders, payments, refunds and stock.
- The reviewer also signed off infrastructure-only follow-up `0cde5cbf`; no
  runtime, fixture, generator or test behavior changed after runtime review.
- CI run `48643875646` passed the complete hosted suite at `0cde5cbf`.
- Final documentation updates record verified outcomes and do not change the app.
- Working directory and origin were checked before every commit/push. The
  separate completed assignment checkout remains unchanged and clean.
- Owned local preview servers and browser sessions were stopped after QA.
