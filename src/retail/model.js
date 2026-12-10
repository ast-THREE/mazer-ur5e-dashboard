// Commerce transformations use integer paise; rounding happens only for display.
export const ORDER_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'returned', 'cancelled'];
export const STATUS_LABELS = { pending: 'Awaiting payment', processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered', returned: 'Returned', cancelled: 'Cancelled' };
export const CHANNEL_LABELS = { online_store: 'Online store', marketplace: 'Marketplace', social: 'Social' };
export const PAYMENT_LABELS = { pending: 'Payment pending', paid: 'Paid', refunded: 'Refunded', refund_pending: 'Refund pending', void: 'Not charged' };
export const METHOD_LABELS = { upi: 'UPI', card: 'Card', cash_on_delivery: 'Cash on delivery' };
const DAY = 86400000;
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const timestamp = value => typeof value === 'string' && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value));
export const dayKey = value => new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 10);

export function validateData(data) {
  const fail = message => { throw new Error(`Invalid dataset: ${message}`); };
  if (data?.schemaVersion !== 2 || data?.source?.kind !== 'synthetic') fail('expected schema version 2 and synthetic source.');
  const source = data.source;
  if (typeof source.business !== 'string' || source.currency !== 'INR' || source.timeZone !== 'Asia/Kolkata' || !validDate(source.periodStart) || !validDate(source.periodEnd) || !timestamp(source.asOf)) fail('invalid source, currency or snapshot dates.');
  const start = Date.parse(`${source.periodStart}T00:00:00+05:30`);
  const end = Date.parse(source.asOf);
  if (start >= end || end !== Date.parse(`${source.periodEnd}T00:00:00+05:30`) + DAY) fail('asOf must be midnight IST after the period end.');
  const unique = (list, label) => {
    if (!Array.isArray(list)) fail(`missing ${label}.`);
    const map = new Map();
    for (const item of list) {
      if (!record(item) || typeof item.id !== 'string' || !item.id || map.has(item.id)) fail(`duplicate or missing ${label} ID.`);
      map.set(item.id, item);
    }
    return map;
  };
  const products = unique(data.products, 'products');
  const customers = unique(data.customers, 'customers');
  unique(data.orders, 'orders');
  for (const p of products.values()) {
    if (typeof p.name !== 'string' || typeof p.category !== 'string' || !integer(p.unitPricePaise) || !integer(p.stockOnHand) || !integer(p.reorderPoint)) fail('invalid product or stock.');
  }
  for (const c of customers.values()) {
    if (![c.name, c.city, c.state].every(v => typeof v === 'string' && v)) fail('invalid customer.');
  }
  for (const o of data.orders) {
    const created = Date.parse(o.createdAt);
    if (!customers.has(o.customerId) || !ORDER_STATUSES.includes(o.status) || !Object.hasOwn(CHANNEL_LABELS, o.channel) || !Object.hasOwn(PAYMENT_LABELS, o.paymentStatus) || !Object.hasOwn(METHOD_LABELS, o.paymentMethod)) fail('unknown customer, channel or status.');
    if (!timestamp(o.createdAt) || created < start || created >= end || !validDate(o.promisedDeliveryDate) || o.promisedDeliveryDate < dayKey(o.createdAt)) fail('invalid order date.');
    if (!Array.isArray(o.lineItems) || !o.lineItems.length) fail('missing order items.');
    let subtotal = 0;
    const seen = new Set();
    for (const line of o.lineItems) {
      if (!record(line) || !products.has(line.productId) || seen.has(line.productId) || !integer(line.quantity) || line.quantity < 1 || !integer(line.unitPricePaise)) fail('invalid product reference, quantity or item price.');
      seen.add(line.productId);
      subtotal += line.quantity * line.unitPricePaise;
    }
    for (const key of ['subtotalPaise', 'discountPaise', 'shippingPaise', 'totalPaise', 'paidPaise', 'refundedPaise']) if (!integer(o[key])) fail('amounts must be non-negative integer paise.');
    if (!Number.isSafeInteger(subtotal) || subtotal !== o.subtotalPaise || o.discountPaise > subtotal || o.totalPaise !== subtotal - o.discountPaise + o.shippingPaise || o.paidPaise > o.totalPaise || o.refundedPaise > o.paidPaise) fail('order or refund arithmetic does not balance.');
    if (!Array.isArray(o.timeline) || !o.timeline.length) fail('missing order timeline.');
    let previous = created;
    const events = new Set();
    for (const e of o.timeline) {
      if (!record(e) || !['order_placed', 'payment_captured', 'shipped', 'delivered', 'returned', 'cancelled', 'refund_issued'].includes(e.event) || !timestamp(e.at) || Date.parse(e.at) < previous || Date.parse(e.at) >= end || events.has(e.event)) fail('invalid or unordered timeline.');
      events.add(e.event); previous = Date.parse(e.at);
    }
    if (o.timeline[0].event !== 'order_placed' || Date.parse(o.timeline[0].at) !== created || events.has('payment_captured') !== (o.paidPaise > 0) || events.has('refund_issued') !== (o.refundedPaise > 0)) fail('timeline and payment amounts disagree.');
    const paths = { pending: [], processing: [], shipped: ['shipped'], delivered: ['shipped', 'delivered'], returned: ['shipped', 'delivered', 'returned'], cancelled: ['cancelled'] };
    const path = paths[o.status];
    if (['shipped', 'delivered', 'returned', 'cancelled'].some(event => events.has(event) !== path.includes(event))) fail('fulfilment status and timeline disagree.');
    if ((['pending', 'void'].includes(o.paymentStatus) && (o.paidPaise || o.refundedPaise)) || (o.paymentStatus === 'paid' && (o.paidPaise !== o.totalPaise || o.refundedPaise)) || (o.paymentStatus === 'refunded' && (!o.paidPaise || o.refundedPaise !== o.paidPaise)) || (o.paymentStatus === 'refund_pending' && (!(o.paidPaise > o.refundedPaise) || !['returned', 'cancelled'].includes(o.status))) || (o.status === 'pending' && (o.paidPaise || o.paymentStatus !== 'pending'))) fail('payment status and amounts disagree.');
    if (o.reason !== null && typeof o.reason !== 'string') fail('invalid order reason.');
  }
  return data;
}

export function reportingRange(data, period = 'all') {
  const end = Date.parse(data.source.asOf);
  const fullStart = Date.parse(`${data.source.periodStart}T00:00:00+05:30`);
  const days = period === '7' ? 7 : period === '30' ? 30 : Math.round((end - fullStart) / DAY);
  const start = Math.max(fullStart, end - days * DAY);
  return { start, end, startDate: dayKey(new Date(start).toISOString()), endDate: dayKey(new Date(end - 1).toISOString()), days: Math.round((end - start) / DAY) };
}

export function cohortOrders(data, period = 'all') {
  const { start, end } = reportingRange(data, period);
  return data.orders.filter(o => Date.parse(o.createdAt) >= start && Date.parse(o.createdAt) < end);
}

export function summarize(data, orders = data.orders) {
  const counts = Object.fromEntries(ORDER_STATUSES.map(status => [status, 0]));
  const firstOrders = new Map();
  for (const o of [...data.orders].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id))) if (!firstOrders.has(o.customerId)) firstOrders.set(o.customerId, o.id);
  const customers = new Set();
  const returning = new Set();
  let paidPaise = 0, refundedPaise = 0, refundedOrders = 0, pendingRefunds = 0;
  for (const o of orders) {
    counts[o.status]++; customers.add(o.customerId);
    if (firstOrders.get(o.customerId) !== o.id) returning.add(o.customerId);
    paidPaise += o.paidPaise; refundedPaise += o.refundedPaise;
    if (o.refundedPaise > 0) refundedOrders++;
    if (o.paymentStatus === 'refund_pending') pendingRefunds++;
  }
  return { orders: orders.length, customers: customers.size, returningCustomers: returning.size, paidPaise, refundedPaise, netCashPaise: paidPaise - refundedPaise, refundedOrders, pendingRefunds, counts, open: counts.pending + counts.processing + counts.shipped };
}

export function filterOrders(data, orders, { search = '', channel = 'all', status = 'all', payment = 'all', ascending = false } = {}) {
  const customers = new Map(data.customers.map(c => [c.id, c]));
  const products = new Map(data.products.map(p => [p.id, p]));
  const query = search.trim().toLocaleLowerCase();
  return orders.filter(o => (channel === 'all' || o.channel === channel) && (status === 'all' || o.status === status) && (payment === 'all' || o.paymentStatus === payment) && (!query || [o.id, customers.get(o.customerId)?.name, customers.get(o.customerId)?.city, o.reason, ...o.lineItems.map(line => products.get(line.productId)?.name)].join(' ').toLocaleLowerCase().includes(query)))
    .sort((a, b) => (ascending ? 1 : -1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id)));
}

export function chartSeries(data, orders, period = 'all') {
  const range = reportingRange(data, period);
  const width = range.days > 30 ? 7 : 1;
  const buckets = [];
  for (let start = range.start; start < range.end; start += width * DAY) {
    const end = Math.min(range.end, start + width * DAY);
    const rows = orders.filter(o => Date.parse(o.createdAt) >= start && Date.parse(o.createdAt) < end);
    buckets.push({ startDate: dayKey(new Date(start).toISOString()), endDate: dayKey(new Date(end - 1).toISOString()), ...summarize(data, rows) });
  }
  return buckets;
}

export const stockState = product => product.stockOnHand === 0 ? 'out' : product.stockOnHand <= product.reorderPoint ? 'low' : 'healthy';
export function inventory(data, filter = 'attention') {
  return data.products.filter(p => filter === 'all' || (filter === 'attention' ? stockState(p) !== 'healthy' : stockState(p) === filter)).sort((a, b) => a.stockOnHand - b.stockOnHand || a.id.localeCompare(b.id));
}
export function channelTotals(orders) {
  return Object.keys(CHANNEL_LABELS).map(id => ({ id, orders: orders.filter(o => o.channel === id).length, netCashPaise: orders.filter(o => o.channel === id).reduce((sum, o) => sum + o.paidPaise - o.refundedPaise, 0) }));
}
export function topProducts(data, orders) {
  const units = new Map();
  for (const o of orders.filter(o => !['cancelled', 'returned'].includes(o.status))) for (const line of o.lineItems) units.set(line.productId, (units.get(line.productId) || 0) + line.quantity);
  return data.products.map(p => ({ ...p, units: units.get(p.id) || 0 })).filter(p => p.units).sort((a, b) => b.units - a.units || a.id.localeCompare(b.id)).slice(0, 5);
}
export function deliveryState(order, data) {
  if (['returned', 'cancelled', 'delivered'].includes(order.status)) return null;
  return order.promisedDeliveryDate < dayKey(data.source.asOf) ? 'Past promised date' : 'Due ' + order.promisedDeliveryDate;
}
export const formatMoney = paise => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(paise / 100);
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function toCsv(data, orders) {
  const customers = new Map(data.customers.map(c => [c.id, c]));
  const products = new Map(data.products.map(p => [p.id, p]));
  const cell = value => {
    let text = String(value ?? '');
    if (/^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const header = ['Order ID', 'Created IST', 'Customer', 'City', 'Channel', 'Order status', 'Payment status', 'Products', 'Total (INR)', 'Paid (INR)', 'Refunded (INR)', 'Net cash (INR)'];
  const rows = orders.map(o => [o.id, o.createdAt, customers.get(o.customerId).name, customers.get(o.customerId).city, CHANNEL_LABELS[o.channel], STATUS_LABELS[o.status], PAYMENT_LABELS[o.paymentStatus], o.lineItems.map(l => `${products.get(l.productId).name} × ${l.quantity}`).join('; '), ...[o.totalPaise, o.paidPaise, o.refundedPaise, o.paidPaise - o.refundedPaise].map(v => (v / 100).toFixed(2))]);
  return '\uFEFF' + [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
