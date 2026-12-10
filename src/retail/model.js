// Pure transformations shared by the UI and focused data-integrity tests.
export function validateData(data) {
  const fail = (message) => { throw new Error(`Invalid dataset: ${message}`); };
  if (data?.schemaVersion !== 1 || data?.source?.kind !== 'recorded-simulation') fail('expected schema version 1 and recorded-simulation source.');
  if (!Array.isArray(data.scenarios) || !data.catalog || !Number.isFinite(data.limits?.positionErrorMm) || data.limits.positionErrorMm <= 0) fail('missing scenarios, catalog or positive placement limit.');
  const ids = new Set();
  for (const [id, product] of Object.entries(data.catalog)) {
    if (!id || typeof product.name !== 'string' || typeof product.short !== 'string' || !/^#[0-9a-f]{6}$/i.test(product.color)) fail('invalid product catalog.');
  }
  for (const s of data.scenarios) {
    if (!s || typeof s.scenario !== 'string' || !s.scenario || ids.has(s.scenario)) fail('scenario IDs must be unique strings.');
    ids.add(s.scenario);
    if (typeof s.success !== 'boolean' || !Number.isFinite(Date.parse(s.checked_at_utc)) || !Array.isArray(s.events) || !Array.isArray(s.orders) || !s.placed) fail(`incomplete scenario ${s.scenario}.`);
    let previous = -Infinity;
    for (const e of s.events) {
      if (typeof e.event !== 'string' || !Number.isFinite(e.sim_time_s) || e.sim_time_s < previous || !Number.isFinite(e.received_unix_s)) fail(`invalid or unordered event in ${s.scenario}.`);
      if (e.order_id !== null && typeof e.order_id !== 'string') fail('invalid event order ID.');
      if (e.item && !Object.hasOwn(data.catalog, e.item)) fail('unknown event product.');
      if (e.items && (!Array.isArray(e.items) || e.items.some(id => !Object.hasOwn(data.catalog, id)))) fail('unknown requested product.');
      previous = e.sim_time_s;
    }
    for (const order of s.orders) {
      if (!Array.isArray(order.items) || order.items.some(id => !Object.hasOwn(data.catalog, id)) || !Number.isFinite(order.accepted_sim_s) || !Number.isFinite(order.completed_sim_s) || order.completed_sim_s < order.accepted_sim_s) fail('invalid completed order.');
    }
    for (const [id, p] of Object.entries(s.placed)) {
      if (!Object.hasOwn(data.catalog, id) || !Number.isFinite(p.position_error_mm) || p.position_error_mm < 0) fail('invalid placement measurement.');
    }
  }
  return data;
}

export function summarize(data) {
  const placements = data.scenarios.flatMap(s => Object.values(s.placed));
  return {
    scenarios: data.scenarios.length,
    verified: data.scenarios.filter(s => s.success).length,
    completed: data.scenarios.reduce((n, s) => n + s.orders.length, 0),
    placements: placements.length,
    meanError: placements.length ? placements.reduce((n, p) => n + p.position_error_mm, 0) / placements.length : null,
  };
}

export function buildAttempts(data) {
  return data.scenarios.flatMap(s => {
    const rows = [];
    const active = new Map();
    s.events.forEach((e, index) => {
      if (e.event === 'accepted' || e.event === 'rejected') {
        const row = { key: `${s.scenario}:${index}`, id: e.order_id, scenario: s.scenario, status: e.event === 'rejected' ? 'rejected' : 'incomplete', items: e.items || [], reason: e.reason || '', start: e.sim_time_s, end: null, unix: e.received_unix_s, events: [e] };
        rows.push(row);
        if (e.event === 'accepted') active.set(e.order_id, row);
      } else if (active.has(e.order_id)) {
        const row = active.get(e.order_id);
        row.events.push(e);
        if (['completed', 'stopped', 'failed'].includes(e.event)) {
          row.status = e.event === 'failed' ? 'stopped' : e.event;
          row.end = e.sim_time_s;
          row.reason = e.reason || '';
          active.delete(e.order_id);
        }
      }
    });
    return rows;
  });
}

export function filterAttempts(rows, { search = '', scenario = 'all', status = 'all', ascending = false } = {}, catalog = {}) {
  const query = search.trim().toLocaleLowerCase();
  return rows.filter(row => (scenario === 'all' || row.scenario === scenario) && (status === 'all' || row.status === status) && (!query || [row.id, row.scenario, row.status, row.reason, ...row.items.flatMap(id => [id, catalog[id]?.name || ''])].join(' ').toLocaleLowerCase().includes(query)))
    .sort((a, b) => ascending ? a.unix - b.unix : b.unix - a.unix);
}

export function placementSeries(scenario) {
  if (!scenario?.orders.length) return { points: [], placements: [], start: 0, end: 0 };
  const start = Math.min(...scenario.orders.map(o => o.accepted_sim_s));
  const end = Math.max(...scenario.orders.map(o => o.completed_sim_s));
  const ids = new Set(scenario.orders.map(o => o.order_id));
  const placements = scenario.events.filter(e => e.event === 'placed' && ids.has(e.order_id) && e.sim_time_s >= start && e.sim_time_s <= end);
  return {
    start, end,
    placements: placements.map((e, i) => ({ elapsed: e.sim_time_s - start, item: e.item, count: i + 1 })),
    points: [{ x: 0, y: 0 }, ...placements.map((e, i) => ({ x: e.sim_time_s - start, y: i + 1 })), { x: end - start, y: placements.length }],
  };
}

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Export only the currently filtered results, not just the visible page.
export function toCsv(rows, catalog) {
  const cell = (value) => {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const header = ['Order ID', 'Scenario', 'Products', 'Status', 'Duration (sim seconds)', 'Reason', 'Recorded UTC'];
  const body = rows.map(r => [r.id, r.scenario, r.items.map(id => catalog[id]?.name || id).join('; '), r.status, r.end === null ? '' : (r.end - r.start).toFixed(3), r.reason, new Date(r.unix * 1000).toISOString()]);
  return '\uFEFF' + [header, ...body].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
