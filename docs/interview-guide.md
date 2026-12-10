# Interview guide

## Explain the implementation in one minute

“I adapted the official Mazer Bootstrap 5 dashboard into Cellops, an interface
for reviewing UR5e retail-cell simulation orders. I kept Mazer's layout,
Bootstrap components, Sass, fonts and sidebar. I changed the content, design
and behavior rather than building an unrelated application. Since no layout or
dataset was supplied, I made the retail-cell theme an explicit assumption.
The dashboard fetches local JSON copied from three pinned verification runs.
Pure JavaScript functions calculate the cards, preserve rejected replays as
separate attempts and build the chart. Browser tests exercise the production
build on desktop and mobile, including failure and empty states.”

## Follow one datum from disk to screen

1. Vite copies `src/static/data.json` into the build root without bundling it into
   JavaScript. `fetch()` reads it at runtime, relative to the deployment base.
2. `validateData()` checks the version, recorded-source marker, catalog, scenario
   IDs, event ordering, timestamps, completed-order timing and measurements.
3. `summarize()` averages the nine recorded 3D center errors. Each placement gets
   equal weight. Formatting rounds the mean to 1.73 mm only at display time.
4. `buildAttempts()` pairs accepted requests with terminal events. Its key uses
   the scenario and event index, not the reusable order ID. A replay rejection
   therefore remains distinct from the successful original request.
5. `placementSeries()` counts successful-order `placed` events, offset from the
   first successful acceptance. The step line holds its previous value until
   the recorded placement time; it does not interpolate a gradual placement.
6. Rendering updates the DOM, Chart.js canvas and accessible chart data together.
   Filters and pagination operate on the derived rows rather than the raw JSON.

## Decisions and trade-offs

| Decision | Why it fits this assessment | Trade-off / next step |
|---|---|---|
| Keep Mazer and Bootstrap instead of adding a UI framework | Demonstrates understanding of an existing codebase and uses its grid, components and styles | For a much larger application, structured components and typed contracts would help |
| Separate pure model functions from DOM rendering | Makes the subtle event/replay and aggregation logic independently testable | It is a small ES-module architecture, not a full state-management system |
| Use a static JSON fetch | Real external data binding without needing ROS or a backend during assessment | A live bridge would need authentication, freshness rules, reconnect handling and a server-side contract |
| Copy unchanged scenario objects with pinned provenance | Every displayed measurement can be traced to the original evidence | The fixture is a snapshot and does not update by itself |
| Treat each rejection as a separate attempt | Prevents replay checks from turning successful orders into failures | Product payloads absent from the evidence remain unknown |
| Use simulated time for the execution chart | Matches the source event clock and keeps the label honest | It is not wall-clock duration or throughput benchmarking |
| Keep summary scope fixed and label it | Avoids quietly changing headline totals when comparing one scenario | Table filters and chart selection are intentionally independent |
| Show expected guardrail rejections in a neutral style | Rejections test validation; they do not mean the robot malfunctioned | Failed operational orders would merit a different hierarchy in a live product |
| Use a step chart plus an HTML data table | A placement happens at a discrete recorded instant; the table works without reading canvas pixels | Chart and table must be updated from the same series |
| Preserve Mazer's sidebar and expose its one instance | Adds Escape, focus trapping and inert background without double-registering handlers | The upstream implementation is still coupled to its CSS breakpoint at 1200px |
| Use local fonts, image and icons | Reviewers need no runtime CDN and see the actual source workcell | Bundle includes the complete Mazer Bootstrap CSS, which could be reduced later |
| Pin npm dependencies and build only the assessment entry | Reproducible clean setup; unused editor/chart/demo modules do not ship | Upstream demo HTML is retained as source reference rather than supported app routes |
| Keep operations read-only | Scope is front-end customization; there is no robot-control backend | A real operator console needs separate authorization and command feedback |

## Explain the numbers honestly

- **3 / 3** means three recorded verifier scenarios passed, not a 100% operational
  success-rate estimate.
- **4 completed orders** comes from one nominal order, one shifted-stock order,
  and two orders on the same tray in the split scenario.
- **9 placements** means three cartons in each of the three recordings. Those
  are repeated observations of the same three product types.
- **1.73 mm** is mean final center error measured from independent Gazebo poses.
  It is not camera detection error or a hardware accuracy specification.
- **11 rejected requests** include intentionally invalid, busy, replay and
  already-placed requests. One accepted missing-stock request stopped.
- The image is a reference capture. There is no live camera or live-ready badge.

## Examples of bugs worth discussing

Mazer's nested `#main-content` padding and flex sizing initially made the mobile
layout wider than the viewport. Scoped overrides fixed the actual inherited
rules, with checks at 320, 390, 768 and 1440 pixels.

The chart's initial step setting advanced the displayed count before each
placement timestamp. Inspecting the chart against its accessible event table
revealed it. Holding the old count until the event fixed the data meaning.

Bootstrap modal transitions must finish before a test tries to dismiss them.
The tests wait for modal focus, which is applied when the show transition ends,
instead of relying on arbitrary sleeps. Theme scans wait for animations to
settle; the actual final colors also satisfy contrast checks.

Independent review extended the checks beyond the initial dashboard. It found
that mobile navigation hid the Sources opener before Bootstrap could restore
focus; the fix returns focus to the visible navigation trigger. It also found
modal-only contrast/link issues and an event timeline that could not be focused
for keyboard scrolling. The modal body now has a labeled tab stop, and the
browser suite scans both modals in both themes and exercises PageDown scrolling.
A second review also checked the outline download button while keyboard-focused; its focus style now has the same white-on-blue contrast as hover. This is why passing a scan on the initial screen does not validate every control state.

## What I would add for production

A typed versioned API, server-side validation and authorization, meaningful
freshness/stale states, logging, endpoint-level contract tests, and a deliberate
live connection design. Any robot commands should go through an authorized
backend with acknowledged outcomes; this static viewer cannot provide that.
