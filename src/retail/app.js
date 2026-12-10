import './styles.scss';
import '../assets/js/mazer.js';
import Chart from 'chart.js/auto';
import { validateData, reportingRange, cohortOrders, summarize, filterOrders, chartSeries, inventory, stockState, channelTotals, topProducts, deliveryState, formatMoney as money, escapeHtml as h, toCsv, STATUS_LABELS, CHANNEL_LABELS, PAYMENT_LABELS, METHOD_LABELS } from './model.js';

const $ = selector => document.querySelector(selector);
const state = { data: null, cohort: [], customers: new Map(), products: new Map(), page: 1, pageSize: 5, ascending: false, chartMode: 'net', chart: null };
const date = value => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value.length === 10 ? `${value}T00:00:00+05:30` : value));
const dateTime = value => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
const shortDate = value => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }).format(new Date(`${value}T00:00:00+05:30`));
const title = value => String(value || '').replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const statusIcon = { pending: 'hourglass-split', processing: 'box-seam', shipped: 'truck', delivered: 'check2', returned: 'arrow-return-left', cancelled: 'x' };
const badge = status => `<span class="status-badge status-${status}"><i class="bi bi-${statusIcon[status]}" aria-hidden="true"></i>${STATUS_LABELS[status]}</span>`;

function toast(message) {
  $('#toast-message').textContent = message;
  window.bootstrap.Toast.getOrCreateInstance($('#feedback-toast'), { delay: 3500 }).show();
}

function renderOverview() {
  state.cohort = cohortOrders(state.data, $('#period-filter').value);
  const summary = summarize(state.data, state.cohort);
  const range = reportingRange(state.data, $('#period-filter').value);
  $('#period-label').textContent = `${date(range.startDate)} – ${date(range.endDate)} · orders placed in this period`;
  $('#snapshot-label').textContent = `Snapshot ${date(state.data.source.asOf)} IST`;
  $('#period-filter').options[0].textContent = `All ${reportingRange(state.data).days} days`;
  $('#metric-net').textContent = money(summary.netCashPaise);
  $('#metric-orders').textContent = summary.orders;
  $('#metric-open').textContent = `${summary.open} open · ${summary.counts.cancelled} cancelled`;
  $('#metric-customers').textContent = summary.returningCustomers;
  $('#metric-customer-note').textContent = `Of ${summary.customers} customers · had an earlier order`;
  $('#metric-refunds').textContent = money(summary.refundedPaise);
  $('#metric-refund-note').textContent = `${summary.refundedOrders} refunded · ${summary.pendingRefunds} refund pending`;
  $('#nav-count').textContent = summary.orders;
  $('#empty-dataset').hidden = state.data.orders.length !== 0;
  $('#fulfilment-states').innerHTML = Object.keys(STATUS_LABELS).map(status => `<button class="fulfilment-state" data-status="${status}" aria-pressed="${$('#status-filter').value === status}"><span class="fulfilment-icon status-${status}"><i class="bi bi-${statusIcon[status]}" aria-hidden="true"></i></span><span><strong>${summary.counts[status]}</strong><small>${STATUS_LABELS[status]}</small></span></button>`).join('');
  $('#source-summary').textContent = `${state.data.orders.length} orders, ${state.data.customers.length} customers and ${state.data.products.length} products. Order dates run from ${date(state.data.source.periodStart)} to ${date(state.data.source.periodEnd)}; the snapshot is ${date(state.data.source.asOf)} at 00:00 IST.`;
  renderChart();
  renderChannels();
  renderOrders();
}

function renderChart() {
  const series = chartSeries(state.data, state.cohort, $('#period-filter').value);
  const net = state.chartMode === 'net';
  $('#trend-title').textContent = net ? 'Net cash by order date' : 'Orders by placement date';
  $('#chart-bucket-label').textContent = series.length && reportingRange(state.data, $('#period-filter').value).days > 30 ? '7-day buckets' : 'Daily buckets';
  const totals = summarize(state.data, state.cohort);
  $('#chart-total').textContent = net ? money(totals.netCashPaise) : `${totals.orders} orders`;
  document.querySelectorAll('[data-chart-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.chartMode === state.chartMode)));
  const canvas = $('#commerce-chart');
  canvas.setAttribute('aria-label', `${$('#trend-title').textContent}. ${series.length} date buckets; ${totals.orders} orders, ${money(totals.netCashPaise)} net cash. Exact values are in View chart data.`);
  const css = getComputedStyle(document.documentElement);
  state.chart?.destroy();
  state.chart = new Chart(canvas, {
    type: net ? 'line' : 'bar',
    data: {
      labels: series.map(bucket => shortDate(bucket.startDate)),
      datasets: [{ label: net ? 'Net cash (INR)' : 'Orders', data: series.map(bucket => net ? bucket.netCashPaise : bucket.orders), borderColor: '#31836a', backgroundColor: net ? 'rgba(49,131,106,.09)' : '#31836a', fill: true, tension: .2, borderWidth: 2.5, pointRadius: series.length > 15 ? 0 : 3, pointBackgroundColor: '#fff', pointBorderWidth: 2, borderRadius: 4, maxBarThickness: 30 }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: {
        title: entries => { const bucket = series[entries[0].dataIndex]; return bucket.startDate === bucket.endDate ? date(bucket.startDate) : `${date(bucket.startDate)} – ${date(bucket.endDate)}`; },
        label: entry => net ? `Net cash: ${money(entry.parsed.y)}` : `Orders: ${entry.parsed.y}`,
      } } },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { color: css.getPropertyValue('--muted').trim(), maxTicksLimit: 7, maxRotation: 0, font: { size: 12 } } },
        y: { beginAtZero: true, border: { display: false }, grid: { color: css.getPropertyValue('--line').trim(), drawTicks: false }, ticks: { color: css.getPropertyValue('--muted').trim(), maxTicksLimit: 5, precision: 0, padding: 10, font: { size: 12 }, callback: value => net ? `₹${new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 0 }).format(value / 100)}` : value } },
      },
    },
  });
  $('#chart-caption').textContent = 'Order-date cohorts, valued at the fixed snapshot. INR amounts include shipping.';
  $('#chart-data-body').innerHTML = series.map(bucket => `<tr><td>${h(shortDate(bucket.startDate))}${bucket.startDate === bucket.endDate ? '' : ` – ${h(shortDate(bucket.endDate))}`}</td><td>${bucket.orders}</td><td>${money(bucket.paidPaise)}</td><td>${money(bucket.refundedPaise)}</td><td>${money(bucket.netCashPaise)}</td></tr>`).join('');
}

function renderInventory() {
  const allAlerts = inventory(state.data);
  const rows = inventory(state.data, $('#stock-filter').value);
  const out = state.data.products.filter(p => stockState(p) === 'out').length;
  const low = state.data.products.filter(p => stockState(p) === 'low').length;
  $('#stock-alert-count').textContent = `${allAlerts.length} alerts`;
  $('#stock-summary').textContent = `${low} low · ${out} out`;
  $('#inventory-list').innerHTML = rows.length ? rows.map(p => `<article class="inventory-item"><span class="product-icon"><i class="bi bi-box-seam" aria-hidden="true"></i></span><div class="inventory-product"><strong>${h(p.name)}</strong><small>${h(p.id)} · reorder at ${p.reorderPoint}</small></div><div class="stock-quantity stock-${stockState(p)}"><strong>${p.stockOnHand}</strong><small>${stockState(p) === 'out' ? 'Out of stock' : stockState(p) === 'low' ? 'Low stock' : 'In stock'}</small></div></article>`).join('') : '<p class="section-empty">No products match this stock filter.</p>';
}

function renderChannels() {
  const rows = channelTotals(state.cohort);
  const max = Math.max(1, ...rows.map(row => row.netCashPaise));
  $('#channel-rows').innerHTML = rows.map((row, index) => `<div class="channel-row"><div><strong>${CHANNEL_LABELS[row.id]}</strong><strong>${money(row.netCashPaise)}</strong></div><div class="channel-track"><span style="width:${row.netCashPaise / max * 100}%;--channel-color:${['#31836a', '#4f79a5', '#a17c3b'][index]}"></span></div><small>${row.orders} orders</small></div>`).join('');
  const products = topProducts(state.data, state.cohort);
  $('#top-products').innerHTML = products.length ? products.map((p, index) => `<li><span class="product-rank">${index + 1}</span><span><strong>${h(p.name)}</strong><small>${h(p.category)}</small></span><span class="product-units"><strong>${p.units}</strong><small>units</small></span></li>`).join('') : '<li class="section-empty">No product orders in this period.</li>';
}

function filteredRows() {
  return filterOrders(state.data, state.cohort, { search: $('#order-search').value, channel: $('#channel-filter').value, status: $('#status-filter').value, payment: $('#payment-filter').value, ascending: state.ascending });
}

function renderOrders() {
  const rows = filteredRows();
  const pages = Math.max(1, Math.ceil(rows.length / state.pageSize));
  state.page = Math.max(1, Math.min(state.page, pages));
  const start = (state.page - 1) * state.pageSize;
  $('#order-count').textContent = rows.length;
  $('#orders-body').innerHTML = rows.length ? rows.slice(start, start + state.pageSize).map(o => {
    const customer = state.customers.get(o.customerId);
    return `<tr><td><span class="order-id">${h(o.id)}</span><span class="order-time">${h(date(o.createdAt))}</span></td><td><strong class="customer-name">${h(customer.name)}</strong><span class="order-time">${h(customer.city)}</span></td><td><span class="channel-tag">${CHANNEL_LABELS[o.channel]}</span></td><td>${badge(o.status)}</td><td><span class="payment-label payment-${o.paymentStatus}">${PAYMENT_LABELS[o.paymentStatus]}</span></td><td class="amount-cell">${money(o.totalPaise)}</td><td><button class="details-button" data-order-id="${h(o.id)}" aria-label="View ${h(o.id)} details">Details</button></td></tr>`;
  }).join('') : '<tr><td colspan="7" class="empty-table"><i class="bi bi-search" aria-hidden="true"></i><strong>No matching orders</strong><p>Try a different search, period or filter.</p><button class="btn btn-outline-primary" id="clear-filters">Clear filters</button></td></tr>';
  $('#table-summary').textContent = rows.length ? `Showing ${start + 1}–${Math.min(start + state.pageSize, rows.length)} of ${rows.length} orders` : '0 matching orders';
  $('#page-label').textContent = `${state.page} / ${pages}`;
  $('#previous-page').disabled = state.page <= 1;
  $('#next-page').disabled = state.page >= pages;
  $('#export-button').disabled = !rows.length;
  $('#sort-orders').setAttribute('aria-label', state.ascending ? 'Sort orders newest first' : 'Sort orders oldest first');
  $('#sort-orders').closest('th').setAttribute('aria-sort', state.ascending ? 'ascending' : 'descending');
  $('#sort-orders i').className = `bi bi-sort-${state.ascending ? 'up' : 'down'}`;
  document.querySelectorAll('[data-status]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.status === $('#status-filter').value)));
}

function openDetails(id, opener) {
  const order = state.data.orders.find(o => o.id === id);
  if (!order) return;
  const customer = state.customers.get(order.customerId);
  $('#details-title').textContent = `${order.id} · ${STATUS_LABELS[order.status]}`;
  const delivery = deliveryState(order, state.data);
  $('#details-body').innerHTML = `
    <div class="detail-badges">${badge(order.status)}<span class="payment-label payment-${order.paymentStatus}">${PAYMENT_LABELS[order.paymentStatus]}</span></div>
    <div class="detail-summary"><div><span>Customer</span><strong>${h(customer.name)}</strong><small>${h(customer.city)}, ${h(customer.state)}</small></div><div><span>Placed</span><strong>${h(dateTime(order.createdAt))} IST</strong><small>${CHANNEL_LABELS[order.channel]}</small></div><div><span>Payment method</span><strong>${METHOD_LABELS[order.paymentMethod]}</strong><small>Promised ${h(date(order.promisedDeliveryDate))}</small></div></div>
    ${delivery ? `<p class="delivery-note"><i class="bi bi-truck" aria-hidden="true"></i> ${h(delivery === 'Past promised date' ? delivery : `Due ${date(order.promisedDeliveryDate)}`)} · as of the snapshot</p>` : ''}
    ${order.reason ? `<div class="order-note"><strong>${order.status === 'returned' ? 'Return' : 'Cancellation'} reason:</strong> ${h(title(order.reason))}</div>` : ''}
    ${order.paymentStatus === 'refund_pending' ? `<div class="refund-note"><strong>Refund pending: ${money(order.paidPaise - order.refundedPaise)}</strong><p>No refund has been issued for the outstanding amount. It remains in net cash until the refund is issued.</p></div>` : ''}
    <h3 class="h6">Products</h3><div class="table-responsive detail-items" tabindex="0" role="region" aria-label="Order line items, scroll horizontally if needed"><table class="table table-sm"><thead><tr><th scope="col">Product</th><th scope="col">Qty</th><th scope="col">Unit price</th><th scope="col">Line total</th></tr></thead><tbody>${order.lineItems.map(line => `<tr><td>${h(state.products.get(line.productId).name)}</td><td>${line.quantity}</td><td>${money(line.unitPricePaise)}</td><td>${money(line.quantity * line.unitPricePaise)}</td></tr>`).join('')}</tbody></table></div>
    <dl class="payment-breakdown"><div><dt>Subtotal</dt><dd>${money(order.subtotalPaise)}</dd></div><div><dt>Discount</dt><dd>−${money(order.discountPaise)}</dd></div><div><dt>Shipping</dt><dd>${money(order.shippingPaise)}</dd></div><div class="breakdown-total"><dt>Order total</dt><dd data-money="total">${money(order.totalPaise)}</dd></div><div><dt>Paid</dt><dd data-money="paid">${money(order.paidPaise)}</dd></div><div><dt>Refund issued</dt><dd data-money="refunded">−${money(order.refundedPaise)}</dd></div><div class="breakdown-net"><dt>Net cash collected</dt><dd data-money="net">${money(order.paidPaise - order.refundedPaise)}</dd></div></dl>
    <h3 class="h6 mt-4">Order timeline</h3><p class="timeline-note">Recorded fictional events in IST, up to the fixed snapshot.</p><ol class="event-timeline">${order.timeline.map(event => `<li><time datetime="${h(event.at)}">${h(dateTime(event.at))}</time><strong>${h(title(event.event))}</strong></li>`).join('')}</ol>`;
  const modal = $('#details-modal');
  modal.addEventListener('hidden.bs.modal', () => (opener.isConnected ? opener : $('#order-search')).focus(), { once: true });
  window.bootstrap.Modal.getOrCreateInstance(modal).show();
}

async function loadData() {
  $('#refresh-button').disabled = true;
  $('#retry-button').disabled = true;
  $('#load-error').hidden = true;
  $('#load-status').hidden = false;
  $('#dashboard').setAttribute('aria-busy', 'true');
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 8000);
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}commerce-data.json`, { cache: 'no-store', signal: abort.signal });
    if (!response.ok) throw new Error(`The store data could not be read (HTTP ${response.status}).`);
    const data = validateData(await response.json());
    state.data = data;
    state.customers = new Map(data.customers.map(customer => [customer.id, customer]));
    state.products = new Map(data.products.map(product => [product.id, product]));
    $('#dashboard').hidden = false;
    renderOverview();
    renderInventory();
  } catch (error) {
    $('#dashboard').hidden = true;
    $('#error-message').textContent = error.name === 'AbortError' ? 'The data request timed out. Check the server and try again.' : `${error.message} Check commerce-data.json and serve the dashboard over HTTP.`;
    $('#load-error').hidden = false;
  } finally {
    clearTimeout(timeout);
    $('#load-status').hidden = true;
    $('#dashboard').setAttribute('aria-busy', 'false');
    $('#refresh-button').disabled = false;
    $('#retry-button').disabled = false;
  }
}

// Preserve Mazer's sidebar/backdrop and the reviewed ARIA and focus handling.
const sidebar = $('#sidebar');
const navTrigger = $('.burger-btn');
const desktop = matchMedia('(min-width: 1200px)');
let navigationOpen = false;
function syncNavigation() {
  const open = !desktop.matches && sidebar.classList.contains('active');
  sidebar.inert = !desktop.matches && !open;
  $('#main').inert = open;
  navTrigger.setAttribute('aria-expanded', String(open));
  if (open && !navigationOpen) $('.sidebar-hide').focus();
  if (!open && navigationOpen && !desktop.matches) navTrigger.focus();
  navigationOpen = open;
}
new MutationObserver(syncNavigation).observe(sidebar, { attributes: true, attributeFilter: ['class'] });
desktop.addEventListener('change', syncNavigation);
syncNavigation();
let sourceOpener = null;
$('#source-modal').addEventListener('show.bs.modal', event => { sourceOpener = event.relatedTarget || document.activeElement; });
$('#source-modal').addEventListener('hidden.bs.modal', () => {
  if (!desktop.matches && sidebar.contains(sourceOpener) && !navigationOpen) navTrigger.focus();
  else if (sourceOpener instanceof HTMLElement && sourceOpener.isConnected) sourceOpener.focus();
});
document.addEventListener('keydown', event => {
  if (!navigationOpen) return;
  if (event.key === 'Escape') { window.mazerSidebar.hide(); event.preventDefault(); }
  if (event.key === 'Tab') {
    const items = [...sidebar.querySelectorAll('a[href], button:not([disabled])')].filter(el => el.getClientRects().length);
    if (event.shiftKey && document.activeElement === items[0]) { items.at(-1).focus(); event.preventDefault(); }
    else if (!event.shiftKey && document.activeElement === items.at(-1)) { items[0].focus(); event.preventDefault(); }
  }
});
sidebar.addEventListener('click', event => {
  const link = event.target.closest('.sidebar-link, .brand, .dataset-panel button');
  if (!link) return;
  if (link.matches('a[href^="#"]')) {
    sidebar.querySelectorAll('.sidebar-item').forEach(item => item.classList.remove('active'));
    sidebar.querySelectorAll('[aria-current]').forEach(item => item.removeAttribute('aria-current'));
    link.closest('.sidebar-item')?.classList.add('active');
    link.setAttribute('aria-current', 'location');
  }
  if (!desktop.matches) window.mazerSidebar.hide();
});
function syncThemeButton() {
  const dark = document.documentElement.dataset.bsTheme === 'dark';
  $('#theme-toggle').setAttribute('aria-pressed', String(dark));
  $('#theme-toggle').setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  $('#theme-toggle').innerHTML = `<i class="bi bi-${dark ? 'sun' : 'moon'}" aria-hidden="true"></i>`;
}
syncThemeButton();
$('#theme-toggle').addEventListener('click', () => {
  const theme = document.documentElement.dataset.bsTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.bsTheme = theme;
  try { localStorage.setItem('alder-loom-theme', theme); } catch { /* Theme still works without storage. */ }
  syncThemeButton();
  if (state.data) renderChart();
});
$('#refresh-button').addEventListener('click', loadData);
$('#retry-button').addEventListener('click', loadData);
$('#period-filter').addEventListener('change', () => { state.page = 1; renderOverview(); });
$('.chart-tabs').addEventListener('click', event => {
  const button = event.target.closest('[data-chart-mode]');
  if (button) { state.chartMode = button.dataset.chartMode; renderChart(); }
});
$('#stock-filter').addEventListener('change', renderInventory);
for (const selector of ['#order-search', '#channel-filter', '#status-filter', '#payment-filter']) $(selector).addEventListener(selector === '#order-search' ? 'input' : 'change', () => { state.page = 1; renderOrders(); });
$('#fulfilment-states').addEventListener('click', event => {
  const button = event.target.closest('[data-status]');
  if (!button) return;
  $('#status-filter').value = $('#status-filter').value === button.dataset.status ? 'all' : button.dataset.status;
  state.page = 1; renderOrders(); $('#orders').scrollIntoView({ block: 'start' });
});
$('#sort-orders').addEventListener('click', () => { state.ascending = !state.ascending; state.page = 1; renderOrders(); });
$('#previous-page').addEventListener('click', () => { state.page--; renderOrders(); });
$('#next-page').addEventListener('click', () => { state.page++; renderOrders(); });
$('#orders-body').addEventListener('click', event => {
  const button = event.target.closest('[data-order-id]');
  if (button) openDetails(button.dataset.orderId, button);
  if (event.target.closest('#clear-filters')) {
    $('#order-search').value = ''; $('#channel-filter').value = 'all'; $('#status-filter').value = 'all'; $('#payment-filter').value = 'all'; state.page = 1; renderOrders(); $('#order-search').focus();
  }
});
$('#export-button').addEventListener('click', () => {
  const rows = filteredRows();
  const url = URL.createObjectURL(new Blob([toCsv(state.data, rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'alder-loom-orders.csv'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Exported ${rows.length} orders from the current period and filters.`);
});
loadData();
