import './styles.scss';
import '../assets/js/mazer.js';
import Chart from 'chart.js/auto';
import { validateData, summarize, buildAttempts, filterAttempts, placementSeries, escapeHtml as h, toCsv } from './model.js';

const $ = (selector) => document.querySelector(selector);
const state = { data: null, rows: [], selected: 'nominal', page: 1, pageSize: 5, ascending: false, chart: null };
const names = { nominal: 'Nominal', shifted: 'Shifted stock', split: 'Split orders' };
const descriptions = {
  nominal: 'Three cartons in one order: cereal, tea, then juice. Invalid-input and missing-stock checks are retained in the log.',
  shifted: 'Tea was moved on the lower shelf. The recorded order places tea, juice, then cereal.',
  split: 'One juice order, then a two-carton order on the same tray without restocking.',
};
const title = (value) => String(value || '').replaceAll('_', ' ').replace(/^./, s => s.toUpperCase());
const scenarioName = id => names[id] || title(id);
const fmt = (value, digits = 1) => Number(value).toFixed(digits);
const timeFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const statusIcons = { completed: 'check2', stopped: 'pause-circle', rejected: 'dash-circle', incomplete: 'hourglass-split' };
const badge = status => `<span class="status-badge status-${status}"><i class="bi bi-${statusIcons[status]}" aria-hidden="true"></i>${title(status)}</span>`;

function toast(message) {
  $('#toast-message').textContent = message;
  window.bootstrap.Toast.getOrCreateInstance($('#feedback-toast'), { delay: 3500 }).show();
}

function renderSummary() {
  const summary = summarize(state.data);
  $('#metric-scenarios').innerHTML = `${summary.verified} <small>/ ${summary.scenarios}</small>`;
  $('#metric-orders').textContent = summary.completed;
  $('#metric-items').textContent = summary.placements;
  $('#metric-error').innerHTML = summary.meanError === null ? '—' : `${fmt(summary.meanError, 2)} <small>mm</small>`;
  $('#metric-products').textContent = `${Object.keys(state.data.catalog).length} product types · recorded samples`;
  $('#nav-count').textContent = state.rows.length;
  $('#order-count').textContent = state.rows.length;
  $('#empty-dataset').hidden = summary.scenarios !== 0;
  const dates = state.data.scenarios.map(s => Date.parse(s.checked_at_utc));
  const date = dates.length ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(Math.max(...dates)) : 'No recordings';
  $('#recorded-date').innerHTML = `<i class="bi bi-calendar3" aria-hidden="true"></i> ${h(date)}`;
  $('#loaded-label').textContent = 'Local JSON loaded';
  $('#source-assumption').textContent = state.data.source.assumption || 'UR5e retail-cell theme with recorded simulation data.';
}

function renderScenarioControls() {
  const oldFilter = $('#scenario-filter').value;
  $('#scenario-tabs').innerHTML = state.data.scenarios.map(s => `<button type="button" data-scenario="${h(s.scenario)}" aria-pressed="${s.scenario === state.selected}">${h(scenarioName(s.scenario))}</button>`).join('');
  $('#scenario-filter').innerHTML = '<option value="all">All scenarios</option>' + state.data.scenarios.map(s => `<option value="${h(s.scenario)}">${h(scenarioName(s.scenario))}</option>`).join('');
  if (state.data.scenarios.some(s => s.scenario === oldFilter)) $('#scenario-filter').value = oldFilter;
}

function renderScenario() {
  const scenario = state.data.scenarios.find(s => s.scenario === state.selected);
  document.querySelectorAll('[data-scenario]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.scenario === state.selected)));
  const series = placementSeries(scenario);
  $('#execution-total').textContent = scenario ? `${series.placements.length} cartons · ${fmt(series.end - series.start)} s` : 'No recorded scenario';
  $('#scenario-description').textContent = descriptions[scenario?.scenario] || 'No scenario notes are available.';
  $('#chart-summary').textContent = scenario ? `Cartons placed · ${scenarioName(scenario.scenario)}` : 'No placement data';
  $('#chart-data-body').innerHTML = series.placements.length ? series.placements.map(p => `<tr><td>${fmt(p.elapsed, 3)} s</td><td>${h(state.data.catalog[p.item].name)}</td><td>${p.count}</td></tr>`).join('') : '<tr><td colspan="3">No recorded placements</td></tr>';

  const canvas = $('#execution-chart');
  canvas.setAttribute('aria-label', scenario ? `${scenarioName(scenario.scenario)}: ${series.placements.length} cartons placed in a ${fmt(series.end - series.start)} second successful-order window. Use View chart data for exact values.` : 'No recorded placement data.');
  state.chart?.destroy();
  const css = getComputedStyle(document.documentElement);
  const muted = css.getPropertyValue('--muted').trim();
  const line = css.getPropertyValue('--line').trim();
  state.chart = new Chart(canvas, {
    type: 'line',
    data: { datasets: [{ label: 'Cartons placed', data: series.points, borderColor: '#3578df', backgroundColor: 'rgba(53,120,223,0.075)', fill: true, stepped: 'before', borderWidth: 2.5, pointRadius: 3, pointBackgroundColor: '#fff', pointBorderWidth: 2, pointHoverRadius: 5 }] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { title: items => `${fmt(items[0].parsed.x)} sim seconds`, label: item => `${item.parsed.y} cartons placed` } } },
      scales: {
        x: { type: 'linear', min: 0, max: Math.max(10, Math.ceil((series.end - series.start) / 10) * 10), grid: { display: false }, border: { display: false }, ticks: { maxTicksLimit: 7, color: muted, font: { size: 12 }, callback: value => `${value}s` } },
        y: { min: 0, max: Math.max(3, series.placements.length), border: { display: false }, grid: { color: line, drawTicks: false }, ticks: { stepSize: 1, padding: 12, color: muted, font: { size: 12 } } },
      },
    },
  });
  $('#quality-scenario').textContent = scenario ? scenarioName(scenario.scenario) : 'No scenario';
  const measurements = Object.entries(scenario?.placed || {});
  const limit = state.data.limits.positionErrorMm;
  const passed = measurements.filter(([, p]) => p.position_error_mm <= limit).length;
  $('#quality-result').textContent = `${passed} / ${measurements.length} within limit`;
  $('#quality-limit').textContent = `${limit} mm limit`;
  $('#quality-rows').innerHTML = measurements.length ? measurements.map(([id, p]) => `<div class="quality-row"><div><span>${h(state.data.catalog[id].name)}</span><strong>${fmt(p.position_error_mm, 2)} mm</strong></div><div class="quality-track" role="img" aria-label="${h(state.data.catalog[id].name)}: ${fmt(p.position_error_mm, 2)} mm against a ${limit} mm limit"><span style="width:${Math.min(100, p.position_error_mm / limit * 100)}%;background:${state.data.catalog[id].color}"></span></div></div>`).join('') : '<p class="quality-note">No placement measurements are available.</p>';
}

function filteredRows() {
  return filterAttempts(state.rows, { search: $('#order-search').value, scenario: $('#scenario-filter').value, status: $('#status-filter').value, ascending: state.ascending }, state.data?.catalog);
}

function renderOrders() {
  const rows = filteredRows();
  const pages = Math.max(1, Math.ceil(rows.length / state.pageSize));
  state.page = Math.max(1, Math.min(state.page, pages));
  const start = (state.page - 1) * state.pageSize;
  $('#orders-body').innerHTML = rows.length ? rows.slice(start, start + state.pageSize).map(row => `<tr><td><span class="order-id">${h(row.id)}</span><span class="order-time">${h(timeFormat.format(row.unix * 1000))} IST</span></td><td><span class="scenario-tag">${h(scenarioName(row.scenario))}</span></td><td>${row.items.length ? row.items.map(id => `<span class="product-tag">${h(state.data.catalog[id]?.short || id)}</span>`).join('') : '<span class="not-recorded">Not recorded</span>'}</td><td>${badge(row.status)}</td><td>${row.end === null ? '<span class="not-recorded">—</span>' : `${fmt(row.end - row.start)} s`}</td><td><button class="details-button" data-attempt="${h(row.key)}" aria-label="View ${h(row.id)} ${h(row.status)} details">Details</button></td></tr>`).join('') : '<tr><td colspan="6" class="empty-table"><i class="bi bi-search" aria-hidden="true"></i><strong>No matching records</strong><p>Try a different search or clear the filters.</p><button class="btn btn-outline-primary" id="clear-filters">Clear filters</button></td></tr>';
  $('#table-summary').textContent = rows.length ? `Showing ${start + 1}–${Math.min(start + state.pageSize, rows.length)} of ${rows.length} records` : '0 matching records';
  $('#page-label').textContent = `${state.page} / ${pages}`;
  $('#previous-page').disabled = state.page <= 1;
  $('#next-page').disabled = state.page >= pages;
  $('#export-button').disabled = rows.length === 0;
  $('#sort-orders').setAttribute('aria-label', state.ascending ? 'Sort orders newest first' : 'Sort orders oldest first');
  $('#sort-orders').closest('th').setAttribute('aria-sort', state.ascending ? 'ascending' : 'descending');
}

function openDetails(key, opener) {
  const row = state.rows.find(r => r.key === key);
  if (!row) return;
  $('#details-title').textContent = `${row.id} · ${title(row.status)}`;
  const scenario = state.data.scenarios.find(s => s.scenario === row.scenario);
  const measurements = row.status === 'completed' ? row.items.filter(id => scenario.placed[id]) : [];
  $('#details-body').innerHTML = `${badge(row.status)}<div class="detail-summary"><div><span>Scenario</span><strong>${h(scenarioName(row.scenario))}</strong></div><div><span>Duration (simulation)</span><strong>${row.end === null ? 'Not applicable' : `${fmt(row.end - row.start, 3)} s`}</strong></div><div><span>Products requested</span><strong>${row.items.length ? row.items.map(id => h(state.data.catalog[id].name)).join(', ') : 'Not recorded'}</strong></div></div>${row.reason ? `<div class="alert alert-secondary"><strong>Recorded reason</strong><br />${h(row.reason)}</div>` : ''}${measurements.length ? `<h3 class="h6">Verified placement measurements</h3><div class="table-responsive"><table class="table table-sm"><thead><tr><th scope="col">Product</th><th scope="col">3D error</th><th scope="col">Lift</th><th scope="col">Drift</th></tr></thead><tbody>${measurements.map(id => `<tr><td>${h(state.data.catalog[id].name)}</td><td>${fmt(scenario.placed[id].position_error_mm, 3)} mm</td><td>${Number.isFinite(scenario.motion_checks?.[id]?.measured_lift_mm) ? `${fmt(scenario.motion_checks[id].measured_lift_mm, 3)} mm` : 'Not recorded'}</td><td>${Number.isFinite(scenario.placed[id].drift_between_samples_mm) ? `${fmt(scenario.placed[id].drift_between_samples_mm, 3)} mm` : 'Not recorded'}</td></tr>`).join('')}</tbody></table></div>` : ''}<h3 class="h6 mt-4">Correlated event timeline</h3><p class="timeline-note">Times are absolute simulated seconds within this scenario. Replay rejections are separate requests.</p><ol class="event-timeline">${row.events.map(e => `<li><time>${fmt(e.sim_time_s, 3)} s</time><div><strong>${h(title(e.phase || e.event))}</strong>${e.item ? `<small>${h(state.data.catalog[e.item].name)}</small>` : ''}${e.reason ? `<small>${h(e.reason)}</small>` : ''}</div></li>`).join('')}</ol>`;
  const modal = $('#details-modal');
  modal.addEventListener('hidden.bs.modal', () => opener.focus(), { once: true });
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
    const response = await fetch(`${import.meta.env.BASE_URL}data.json`, { cache: 'no-store', signal: abort.signal });
    if (!response.ok) throw new Error(`The data file could not be read (HTTP ${response.status}).`);
    const data = validateData(await response.json());
    state.data = data;
    state.rows = buildAttempts(data);
    if (!data.scenarios.some(s => s.scenario === state.selected)) state.selected = data.scenarios[0]?.scenario || '';
    renderSummary();
    renderScenarioControls();
    $('#dashboard').hidden = false;
    renderScenario();
    renderOrders();
  } catch (error) {
    $('#dashboard').hidden = true;
    $('#error-message').textContent = error.name === 'AbortError' ? 'The data request timed out. Check the server and try again.' : `${error.message} Check that data.json uses the documented schema and is served over HTTP.`;
    $('#load-error').hidden = false;
  } finally {
    clearTimeout(timeout);
    $('#load-status').hidden = true;
    $('#dashboard').setAttribute('aria-busy', 'false');
    $('#refresh-button').disabled = false;
    $('#retry-button').disabled = false;
  }
}

// Mazer owns sidebar motion/backdrop; this adds ARIA, inert and keyboard focus.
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
$('#source-modal').addEventListener('show.bs.modal', event => {
  sourceOpener = event.relatedTarget || document.activeElement;
});
$('#source-modal').addEventListener('hidden.bs.modal', () => {
  // Mobile navigation is intentionally closed when a resource is opened.
  // Its opener is now inert, so return to the visible navigation trigger.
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
  const link = event.target.closest('.sidebar-link, .brand, .recording-card button');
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
  try { localStorage.setItem('cellops-theme', theme); } catch { /* Theme remains usable without storage. */ }
  syncThemeButton();
  if (state.data) renderScenario();
});
$('#refresh-button').addEventListener('click', loadData);
$('#retry-button').addEventListener('click', loadData);
$('#scenario-tabs').addEventListener('click', event => {
  const button = event.target.closest('[data-scenario]');
  if (button) { state.selected = button.dataset.scenario; renderScenario(); }
});
for (const selector of ['#order-search', '#scenario-filter', '#status-filter']) {
  $(selector).addEventListener(selector === '#order-search' ? 'input' : 'change', () => { state.page = 1; renderOrders(); });
}
$('#sort-orders').addEventListener('click', () => { state.ascending = !state.ascending; state.page = 1; renderOrders(); });
$('#previous-page').addEventListener('click', () => { state.page--; renderOrders(); });
$('#next-page').addEventListener('click', () => { state.page++; renderOrders(); });
$('#orders-body').addEventListener('click', event => {
  const button = event.target.closest('[data-attempt]');
  if (button) openDetails(button.dataset.attempt, button);
  if (event.target.closest('#clear-filters')) {
    $('#order-search').value = ''; $('#scenario-filter').value = 'all'; $('#status-filter').value = 'all'; state.page = 1; renderOrders(); $('#order-search').focus();
  }
});
$('#export-button').addEventListener('click', () => {
  const rows = filteredRows();
  const url = URL.createObjectURL(new Blob([toCsv(rows, state.data.catalog)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'ur5e-recorded-orders.csv'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Exported ${rows.length} records from the current filters.`);
});

loadData();
