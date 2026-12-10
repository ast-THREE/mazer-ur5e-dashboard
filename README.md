# Cellops — Mazer UR5e dashboard

Task 3 front-end skill assessment: a customized **Mazer Bootstrap 5** dashboard
for reviewing recorded retail-cell pick-and-place verification.

**Repository:** [ast-THREE/mazer-ur5e-dashboard](https://github.com/ast-THREE/mazer-ur5e-dashboard)

**Assumption:** no separate design or dataset was supplied. The UR5e retail cell
is the dashboard theme. The local JSON contains recorded Gazebo results from
[UR5e commit c368d59](https://github.com/ast-THREE/ur5e-retail-pick-and-place/tree/c368d59dc379f4cb49813c257afad15641a225b0).
This is a review interface, not live ROS telemetry or a robot-control console.

![Cellops desktop dashboard](artifacts/screenshots/desktop-light.png)

## Run from a clean checkout

Requires **Node.js 22.12 or newer in the 22.x line**, or Node.js 24+, and npm.
Node 22 is recorded in `.nvmrc`. No Python, ROS, Docker or API key is needed.

```bash
git clone https://github.com/ast-THREE/mazer-ur5e-dashboard.git
cd mazer-ur5e-dashboard
npm ci
npm run dev
```

Open the Local URL printed by Vite, normally `http://127.0.0.1:5173/`.
Serve it over HTTP; opening the HTML as a `file://` URL will not load modules
or fetch JSON correctly.

For the production build:

```bash
npm run build
npm run preview
```

The second command normally serves `http://127.0.0.1:4173/`. `dist/` is the
static deployment output. Assets, fonts, icons, screenshot and JSON are local;
no third-party CDN is needed at runtime. Relative build paths support serving
this output at a repository subpath.

## What changed from Mazer

The fork retains the official Mazer Git history, its MIT [LICENSE](LICENSE),
Sass/Bootstrap foundation, local Nunito fonts, Bootstrap Icons, card and sidebar
structure, and sidebar controller. The pinned customization base is
[`6ea47ab`](https://github.com/zuramai/mazer/commit/6ea47abbd5bd60e28b98164e52ada52776e36aca).
[Original Mazer README](docs/MAZER-README.md) is preserved separately.

- Replaced profile statistics in `src/index.html` with the retail-cell overview,
  order log, placement measurements, workcell image, and Bootstrap modals.
- Added a navy/blue visual theme, persistent dark mode, responsive grids,
  accessible mobile navigation, and a horizontally scrollable order table.
- Bound summary cards, chart, measurements, filters and order details to
  `src/static/data.json` through a real `fetch()` request.
- Added scenario switching, combined text/status/scenario filters, chronological
  sorting, pagination, filtered CSV export, reload, retry and empty states.
- Added accessible chart data, labeled controls, keyboard focus management,
  reduced-motion support and automated accessibility checks.
- Kept the original demo sources for reference; the production build includes
  only the customized entry. The old Nunjucks multi-demo copying pipeline and
  unused demo dependencies are replaced by a focused Vite build. Mazer's Sass
  and Bootstrap component implementation are still the UI foundation.
- Updated the build tools and Bootstrap patch version, pinned dependencies, and
  committed the npm lockfile. The obsolete Yarn lock and upstream publishing
  workflows were replaced with this submission's CI.

## Data and calculations

[`src/static/data.json`](src/static/data.json) is the sample dashboard dataset.
Its `source` records the pinned repository, revision, paths, original file SHA-256
checksums and scope. Its three `scenarios` are unchanged parsed copies of
`nominal.json`, `shifted.json`, and `split.json` from that revision. Product
names/colors in `catalog` are presentation metadata. The 20 mm center-error
limit comes from the source order-verification README.

| Dashboard figure | Calculation | Recorded result |
|---|---|---|
| Verified scenarios | Count `success === true` / scenario count | 3 / 3 |
| Completed orders | Sum scenario `orders.length` | 4 |
| Cartons placed | Count keys in scenario `placed` objects | 9 |
| Mean placement error | Mean `placed[*].position_error_mm`, equally weighted per placement | 1.7261746829598743 mm, displayed as 1.73 mm |
| Order log | Each `accepted` request paired with its terminal event, plus each separate `rejected` event | 16 rows: 4 completed, 1 stopped, 11 rejected |
| Duration | Terminal minus accepted `sim_time_s` | Simulated seconds, not wall time |
| Execution chart | Cumulative `placed` events in successful orders, relative to first successful acceptance | 3 placements per scenario |

Summary cards cover **all recordings**. Scenario buttons change the execution
chart and placement-quality card. Table filters affect the log and CSV only.
Reload preserves the selected scenario and valid table filters.

A replay rejection gets its own attempt key (`scenario:event-index`), so it
cannot overwrite the completed request with the same order ID. A rejected
request with no recorded payload displays “Not recorded” for products rather
than inventing them. Its duration is blank. The missing-stock accepted order
ends as “Stopped” and remains visible.

`model.js` validates the schema before rendering and keeps data transformations
independent of the DOM. User-controlled strings are escaped before HTML
rendering; CSV values are quoted and formula-like values are neutralized.
Data loading has HTTP/schema error messages, a timeout, and retry. Empty datasets
produce zero metrics, no invented orders and an explicit empty state.

To deliberately replace the dataset, keep schema version 1 and its catalog,
source, limits and scenario shape. See the checked-in fixture and validator.
Changing only the file is enough; use **Reload data** or refresh the page.
To use an endpoint later, replace the fetch URL in `src/retail/app.js` with an
HTTP endpoint returning the same shape and configure CORS on that server.
Do not put API secrets in this static application.

The fixture is already committed. Optional provenance reproduction, with Python
3 and a checkout containing the pinned UR5e commit:

```bash
python3 scripts/import-recordings.py /path/to/ur5e-retail-pick-and-place
```

## Verification

```bash
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

On a fresh Linux CI host, use `npx playwright install --with-deps chromium`
if Chromium's system libraries are missing. `npm run check` combines unit tests,
build and browser tests once Chromium is installed.

Browser tests run against the **production preview**, at 1440px desktop and
390px mobile widths. They also check 320px and 768px layouts, both themes,
axe WCAG A/AA checks, filtering, pagination, exports, modal focus, scenario
changes, invalid JSON/HTTP errors, retry and empty datasets. No physical robot
or simulation is launched by the dashboard tests.

See [verification results](docs/verification.md),
[QA inventory](docs/qa-plan.md), and [interview guide](docs/interview-guide.md).
Screenshots are in [`artifacts/screenshots/`](artifacts/screenshots/).

## Code map

| File | Responsibility |
|---|---|
| `src/index.html` | Mazer layout adaptation, semantic sections and Bootstrap modals |
| `src/retail/styles.scss` | Theme tokens and overrides on top of Mazer Sass |
| `src/retail/model.js` | Validation, attempts, metrics, filters, chart series and CSV |
| `src/retail/app.js` | Fetch lifecycle, rendering and interaction state |
| `src/assets/static/js/components/sidebar.js` | Original Mazer sidebar; existing instance exposed for keyboard integration |
| `src/static/data.json`, `cell.png` | Pinned recorded dataset and reference screenshot |
| `tests/`, `playwright.config.js` | Data-integrity and production-browser checks |
| `vite.config.js`, `.github/workflows/ci.yml` | Focused static build and CI |

## Scope and trade-offs

The three known simulation scenarios demonstrate the recorded pipeline under
those conditions. They do not estimate reliability across arbitrary layouts,
real lighting, new products or hardware. There is no authentication, backend,
ROS/WebSocket bridge, mutation API, live status, or persisted operational data.
Those are intentionally outside this UI customization assessment. Only theme
preference is stored in the browser.

## Attribution and license

Mazer was created by **Ahmad Saugi (zuramai)** and is MIT licensed. Its original
copyright and full permission notice remain in [LICENSE](LICENSE). This fork
adds the Cellops assessment implementation. The reference recording and image
are from the user's pinned UR5e assignment, linked above; no stock or generated
robot imagery is substituted for that evidence.
