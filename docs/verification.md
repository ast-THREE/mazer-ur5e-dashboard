# Verification record

Task 3 uses the acceptance criteria from the Mazer front-end assessment.
Verification date: **11 December 2026 (Asia/Kolkata)**.

## Source and data integrity

- The working directory is `/home/ast/Documents/ChatGPT/Task3_Mazer_dashboard`,
  outside the UR5e Git checkout.
- The GitHub repository is a real fork of `zuramai/mazer`:
  https://github.com/ast-THREE/mazer-ur5e-dashboard.
- Original Mazer history and MIT license are retained. The base is
  `6ea47abbd5bd60e28b98164e52ada52776e36aca`.
- Compared all three parsed scenario objects against `git show` of UR5e commit
  `c368d59dc379f4cb49813c257afad15641a225b0`: exact matches.
- Independently recomputed the mean from the source with Python's
  `statistics.mean`: **1.7261746829598743 mm**.
- The UR5e working tree remained clean throughout.

## Automated verification

Environment: Node **22.22.1**, npm **9.2.0**, Playwright **1.65.2**, Chromium
**159.0.8154.6**, Linux. Browser checks use headless Chromium because this
execution environment has no display server. Mobile checks emulate touch and
viewport behavior, rather than running on a physical phone.

- `npm test`: **7 / 7 passed**. Covers independent totals, replay identity,
  event timing, split continuity, combined filters, invalid/empty data and
  HTML/CSV escaping.
- `npm run build`: passed; the customized entry and local assets are emitted.
- `npm run test:e2e`: **16 / 16 passed**, 8 scenarios each at **1440 × 1000**
  and **390 × 844**.
- Additional viewport-fit assertions at **320**, **768** and **1440** pixels.
- Axe WCAG 2 A/AA and WCAG 2.1 AA scans: **no violations detected** on the
  initial dashboard in either theme, at desktop and mobile sizes. Automated
  checks are supplemented by the keyboard and visual checks below.
- No uncaught page errors in the tested flows.
- `npm audit --omit=dev`: **0 vulnerabilities reported**.
- `git diff --check`: passed.

## Interaction and visual checks

The production-browser suite covers JSON loading; all scenario buttons;
accessible chart data; reload; combined search/status/scenario filters;
chronological sorting in both directions; pagination; no-results reset;
completed and replay-rejected details; modal dismissal and focus return;
all-filtered-row CSV export; theme persistence; HTTP and malformed-data
failures with retry; empty datasets; and mobile keyboard navigation.

Visually inspected the desktop overview, full order log, quality measurements,
light/dark palettes, mobile overview, a 320px navigation overlay and completed
order details. Also exercised close/open navigation, Escape, following an order
history anchor and changing scenario/filter combinations. The log deliberately
scrolls horizontally on small screens; it does not widen the page. No clipped
controls, overlapping cards, page-level horizontal overflow or unreadable
active navigation labels remained in the inspected final states.

Evidence: [`artifacts/screenshots/`](../artifacts/screenshots/).

## Clean-checkout reproduction

A fresh, independent Git clone of committed snapshot `3263ded7` was created at
`/tmp/mazer-task3-clean-verified`, without uncommitted files or node_modules.
`npm ci`, all 7 model tests, the production build and all 16 production-browser
checks passed there. The documented development server also started from that
checkout. A GitHub clone of the published default branch is checked at handoff.

A separate static HTTP server mounted `dist/` at `/assessment/`; the browser
loaded the dashboard, JSON and assets successfully without failed requests.
Theme switching also worked with localStorage deliberately unavailable.

## Independent review

Pending the independent review and any corrective verification recorded below.
