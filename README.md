# Alder & Loom — Merchant Desk

Task 3 front-end assessment: a **Mazer Bootstrap 5** customization for a
fictional home and desk goods retailer. Review order cohorts, payments,
refunds, fulfilment, sales channels and stock alerts from local JSON.

[Submission repository](https://github.com/ast-THREE/mazer-ur5e-dashboard) ·
[Interview guide](docs/interview-guide.md) · [Verification](docs/verification.md)

**All business records are fictional.** The supplied deterministic fixture has
342 orders, 251 customer records and 16 products across 90 days, from
12 September through 10 December 2026. Names and transactions are synthetic;
there are no email addresses, phone numbers or street addresses. The snapshot
is **11 December 2026 at 00:00 IST**. The interface is read-only.

![Merchant Desk desktop overview](artifacts/screenshots/desktop-light.png)

## Run from a clean checkout

Requires Node.js **22.12+ in the 22.x line**, or Node.js **24+**, and npm.
Node 22 is recorded in `.nvmrc`. No API key, database or Python is needed to run
the committed application and its JavaScript tests.

```bash
git clone https://github.com/ast-THREE/mazer-ur5e-dashboard.git
cd mazer-ur5e-dashboard
npm ci
npm run dev
```

Open the Local URL printed by Vite, normally `http://127.0.0.1:5173/`.
Use HTTP rather than opening the HTML with a `file://` URL.

For the static production output:

```bash
npm run build
npm run preview
```

Preview normally serves `http://127.0.0.1:4173/`. Deploy `dist/` to a static HTTP
host. Fonts, icons, JSON and scripts are local; no runtime CDN is required.
Relative asset and data paths also support a deployment subpath.

## What the dashboard does

- Changes the reporting period between all 90 days, the last 30 and the last 7.
  Every period is anchored to `source.asOf`, not the machine's current date.
- Calculates net cash, order count, returning customers and issued refunds from
  the selected order cohort. It does not display hardcoded KPI values.
- Switches the chart between net cash and order count, with an accessible HTML
  table containing the exact bucket values.
- Shows all six fulfilment statuses. The status strip filters the order log.
- Searches joined order/customer/product records; combines channel, order-status
  and payment-status filters; sorts dates and paginates results.
- Opens Bootstrap order-detail modals with line-item prices, discounts, shipping,
  paid/refunded amounts, net cash and the chronological delivery/payment timeline.
- Exports **all filtered orders**, including rows beyond the current page, to
  CSV with INR amounts and formula/quote protection. The source JSON is also
  downloadable from Data & definitions.
- Separates four positive low-stock products from one out-of-stock product.
  Inventory can show attention/all/low/out groups and stays tied to the snapshot,
  independently of the order-date filter.
- Supports persistent light/dark themes, keyboard-accessible mobile navigation,
  focus restoration, scrollable data regions, and loading/error/retry/empty states.

## Fixture and data contract

The supplied [`src/static/commerce-data.json`](src/static/commerce-data.json)
uses schema version 2. It is fetched at runtime, so the data is separate from
presentation code. The generator is
[`scripts/generate-commerce-data.py`](scripts/generate-commerce-data.py), seed
**30481**. Optional regeneration needs Python 3 (verified with Python 3.14.4):

```bash
python3 scripts/generate-commerce-data.py
```

Regeneration was compared byte for byte with the supplied fixture. The fixture
is already committed, so regeneration is not part of normal setup.

| Field | Meaning |
|---|---|
| `source` | Fictional/synthetic marker, business, INR currency, IST timezone, period, snapshot boundary and seed |
| `products` | ID, name, category, current unit price, stock on hand and reorder point |
| `customers` | ID, fictional name, city and state |
| `orders` | Customer ID, channel, fulfilment/payment statuses, dated line items and monetary breakdown |
| `lineItems` | Product IDs, positive quantities and historical unit prices |
| `timeline` | Ordered fictional placement, capture, shipment, delivery, return/cancellation and refund events |

All money fields use **integer paise**. Calculations stay in paise; conversion
to rupees occurs only when formatting the interface or CSV. Historical order
prices come from line items, not current catalog prices. The validator checks
IDs/references, integer amounts, subtotal/discount/shipping arithmetic, refund
bounds, source/date boundaries, timeline order and fulfilment/payment consistency.
Malformed data produces a recoverable error instead of a partial dashboard.

## Definitions and reconciled figures

The headline cards, chart, channels and product ranking all use orders created
in the selected reporting period, valued at the fixed snapshot. The table's
extra filters affect only the table and CSV. Inventory uses the complete stock
snapshot. Reload data preserves current controls; a full page reload starts
with the default all-period view, while preserving the theme.

| Figure | Definition | All-period result |
|---|---|---|
| Net cash collected | Sum `paidPaise - refundedPaise` | **₹5,73,990.35** |
| Payments received | Sum `paidPaise` | ₹6,11,314.35 |
| Refunds issued | Sum `refundedPaise` | ₹37,324.00 across 24 orders |
| Orders placed | Count all orders in the cohort, including pending/cancelled/returned | **342** |
| Returning customers | Distinct cohort customers with an earlier order anywhere in this fixture | **73**, among 251 cohort customers |
| Open orders | Awaiting payment + processing + shipped | **20**: 2 + 6 + 12 |
| Delivered / returned / cancelled | Separate fulfilment states | **288 / 20 / 14** |
| Refund pending | `paymentStatus === refund_pending` | **1**, for ₹1,048.10 |
| Stock alerts | Zero stock, or positive stock at/below reorder point | **1 out + 4 low** |

Net cash includes shipping and excludes only refunds already issued. It is not
profit or accounting revenue. A returned order awaiting its refund still
contributes cash until that refund is issued. Fully refunded cancellations have
zero net cash; uncharged cancellations also have zero. A shipped
cash-on-delivery order can remain unpaid.

The last-30-day cohort has **127 orders** and **₹1,88,489.35** net cash. The
last-7-day cohort, **4–10 December**, has **30 orders** and **₹33,994.60** net cash.
Returning-customer counts are **37** and **9** respectively because purchase
history before the selected period is retained.

The chart attributes current order-level cash/refund values to the order's
creation date. It is a cohort chart, not a transaction-date cash-flow ledger.
The 90-day view uses seven-day buckets (the final bucket may be partial);
shorter views use daily buckets. Channel totals reconcile to the same net cash.
Product ranking uses ordered units, excluding cancelled/returned orders and
including still-open orders; it does not invent product-level refund or discount
allocations. Inventory is the supplied stock snapshot, not a ledger reconstructed
by subtracting historical orders.

## Mazer adaptation and attribution

This remains the same fork, with ordinary commits and full upstream history.
Mazer's original MIT [LICENSE](LICENSE), copyright, Sass foundation, Bootstrap
grid/components, local Nunito fonts, Bootstrap Icons, layout structure and
sidebar controller are retained. The upstream source base is
[`6ea47ab`](https://github.com/zuramai/mazer/commit/6ea47abbd5bd60e28b98164e52ada52776e36aca).
The [original Mazer README](docs/MAZER-README.md) is preserved.

The assessment entry is customized in `src/index.html`; other upstream demo
sources remain for reference and are excluded from this application's build.
A focused Vite build replaces the multi-demo copying pipeline and unused demo
dependencies. The sidebar exposes its existing instance so focus behavior can
be integrated without registering its handlers twice. The visual identity,
commerce models, JSON binding, interactions, tests and documentation are the
assessment customization. Superseded domain data, imagery and its importer
have been removed from the current deliverable.

## Verification

```bash
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

A fresh Linux CI host may need `npx playwright install --with-deps chromium`.
After Chromium is installed, `npm run check` runs the model tests, production
build and browser suite together. The browser suite serves **production output**.

Coverage includes status/refund paths, joined records, snapshot date windows,
stock thresholds, full-filtered exports, mobile keyboard behavior, both themes,
modal focus/scrolling and initial/modal/focused-button axe scans. Responsive
checks cover 1440, 768, 390 and 320 pixels. See the
[QA inventory](docs/qa-plan.md) and [verification record](docs/verification.md)
for results, clean-checkout reproduction and the independent review.

## Code map

| File | Responsibility |
|---|---|
| `src/index.html` | Mazer layout adaptation, commerce sections and Bootstrap modals |
| `src/retail/styles.scss` | Merchant Desk identity and responsive/theme overrides on Mazer Sass |
| `src/retail/model.js` | Validation, money arithmetic, cohorts, joins, aggregations, filters and CSV |
| `src/retail/app.js` | Fetch lifecycle, DOM/chart rendering and interaction state |
| `src/static/commerce-data.json` | Supplied deterministic fictional fixture |
| `scripts/generate-commerce-data.py` | Optional fixture reproduction |
| `tests/`, `playwright.config.js` | Model and production-browser verification |
| `docs/interview-guide.md` | Decisions, trade-offs and explanations for an interview |

There is no live payment gateway, order mutation API, authentication, backend
or stored customer account. An actual commerce integration would need those
contracts, freshness rules and authorization on the server. Only theme
preference is stored in the browser.
