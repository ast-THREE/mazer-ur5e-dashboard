import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateData, reportingRange, cohortOrders, summarize, chartSeries, filterOrders, inventory, stockState, channelTotals, topProducts, deliveryState, formatMoney, escapeHtml, toCsv } from '../src/retail/model.js';
const data = JSON.parse(readFileSync(new URL('../src/static/commerce-data.json', import.meta.url)));

test('supplied fictional fixture has the independently reconciled totals', () => {
  validateData(data);
  const summary = summarize(data);
  assert.equal(data.source.kind, 'synthetic');
  assert.equal(data.products.length, 16);
  assert.equal(data.customers.length, 251);
  assert.equal(summary.orders, 342);
  assert.equal(summary.paidPaise, 61131435);
  assert.equal(summary.refundedPaise, 3732400);
  assert.equal(summary.netCashPaise, 57399035);
  assert.equal(summary.returningCustomers, 73);
  assert.equal(summary.open, 20);
  assert.deepEqual(summary.counts, {pending:2,processing:6,shipped:12,delivered:288,returned:20,cancelled:14});
  assert.equal(formatMoney(summary.netCashPaise), '₹5,73,990.35');
});

test('issued refunds are subtracted once; void cancellations and pending refunds stay distinct', () => {
  const summary = summarize(data);
  assert.equal(summary.refundedOrders, 24);
  assert.equal(summary.pendingRefunds, 1);
  const cancelledRefunds = data.orders.filter(o => o.status === 'cancelled' && o.refundedPaise > 0);
  assert.equal(cancelledRefunds.length, 5);
  assert.ok(cancelledRefunds.every(o => o.paidPaise - o.refundedPaise === 0));
  const pending = data.orders.find(o => o.paymentStatus === 'refund_pending');
  assert.equal(pending.id, 'AL-26289');
  assert.equal(pending.refundedPaise, 0);
  assert.equal(summarize(data,[pending]).netCashPaise,104810);
  const voidOrders = data.orders.filter(o => o.paymentStatus === 'void');
  assert.equal(voidOrders.length,9);
  assert.equal(summarize(data,voidOrders).netCashPaise,0);
});

test('order totals reconcile discounts and shipping using historical line-item prices', () => {
  for (const o of data.orders) {
    const subtotal = o.lineItems.reduce((sum,line) => sum + line.quantity * line.unitPricePaise,0);
    assert.equal(o.totalPaise,subtotal-o.discountPaise+o.shippingPaise);
    assert.ok(o.refundedPaise <= o.paidPaise);
    assert.ok(Number.isSafeInteger(o.totalPaise));
  }
  const changed = structuredClone(data);
  changed.products[0].unitPricePaise += 100; // current catalog price is not historical order price
  validateData(changed);
  assert.equal(summarize(changed).netCashPaise,57399035);
});

test('all six fulfilment paths validate; shipped COD can be unpaid', () => {
  for (const status of ['pending','processing','shipped','delivered','returned','cancelled']) assert.ok(data.orders.some(o => o.status === status));
  const cod = data.orders.find(o => o.status === 'shipped' && o.paymentMethod === 'cash_on_delivery');
  assert.ok(cod);
  assert.equal(cod.paymentStatus,'pending');
  assert.equal(cod.paidPaise,0);
  assert.ok(cod.timeline.some(e => e.event === 'shipped'));
  assert.ok(!cod.timeline.some(e => e.event === 'payment_captured'));
});

test('relative date windows use the snapshot boundary, not the execution clock', () => {
  const range=reportingRange(data,'7');
  assert.equal(range.startDate,'2026-12-04');
  assert.equal(range.endDate,'2026-12-10');
  assert.equal(range.end,Date.parse(data.source.asOf));
  assert.equal(range.days,7);
  assert.equal(reportingRange(data).days,90);
  assert.equal(cohortOrders(data,'7').length,30);
  assert.equal(cohortOrders(data,'30').length,127);
  assert.equal(summarize(data,cohortOrders(data,'7')).netCashPaise,3399460);
  assert.equal(summarize(data,cohortOrders(data,'30')).netCashPaise,18848935);
});

test('returning customers include purchases before the selected period', () => {
  const seven = summarize(data,cohortOrders(data,'7'));
  assert.equal(seven.customers,29);
  assert.equal(seven.returningCustomers,9);
  assert.equal(summarize(data,cohortOrders(data,'30')).returningCustomers,37);
});

test('chart buckets and channels conserve cohort totals without dropping partial weeks', () => {
  for(const period of ['all','30','7']) {
    const orders = cohortOrders(data,period);
    const series = chartSeries(data,orders,period);
    const totals = summarize(data,orders);
    assert.equal(series.length,period==='all'?13:Number(period));
    assert.equal(series.reduce((sum,b) => sum+b.netCashPaise,0),totals.netCashPaise);
    assert.equal(series.reduce((sum,b) => sum+b.orders,0),totals.orders);
    assert.equal(series.at(-1).endDate,'2026-12-10');
    assert.equal(channelTotals(orders).reduce((sum,c)=>sum+c.netCashPaise,0),totals.netCashPaise);
  }
});

test('combined filters join customers/products and retain chronological sorting', () => {
  const options={status:'delivered',channel:'online_store',payment:'paid'};
  const expected=data.orders.filter(o=>o.status==='delivered'&&o.channel==='online_store'&&o.paymentStatus==='paid');
  assert.equal(filterOrders(data,data.orders,options).length,expected.length);
  const customer=data.customers.find(c=>c.id===expected[0].customerId);
  assert.ok(filterOrders(data,data.orders,{...options,search:customer.name}).length>0);
  assert.ok(filterOrders(data,data.orders,{search:'  FELT DESK MAT  '}).length>0);
  assert.equal(filterOrders(data,data.orders,{search:'does-not-exist'}).length,0);
  assert.equal(filterOrders(data,data.orders,{ascending:true})[0].id,'AL-26001');
  assert.equal(filterOrders(data,data.orders)[0].id,'AL-26342');
});

test('inventory separates zero stock from positive low stock, including the boundary', () => {
  assert.equal(inventory(data).length,5);
  assert.equal(inventory(data,'low').length,4);
  assert.equal(inventory(data,'out').length,1);
  assert.equal(inventory(data,'all').length,16);
  assert.equal(inventory(data,'out')[0].id,'AL-KIT-203');
  assert.equal(stockState({stockOnHand:0,reorderPoint:9}),'out');
  assert.equal(stockState({stockOnHand:9,reorderPoint:9}),'low');
  assert.equal(stockState({stockOnHand:10,reorderPoint:9}),'healthy');
  assert.ok(topProducts(data,data.orders).every(p=>p.units>0));
});

test('invalid joins, currency arithmetic, snapshot dates and status paths are rejected', () => {
  const mutations=[d=>d.schemaVersion=1,d=>d.orders[0].customerId='missing',d=>d.orders[0].lineItems[0].productId='missing',d=>d.orders[0].paidPaise=.5,d=>d.orders[0].refundedPaise=d.orders[0].paidPaise+1,d=>d.orders[0].totalPaise++,d=>d.orders[0].discountPaise=d.orders[0].subtotalPaise+1,d=>d.orders[0].status='shipped',d=>d.orders.push(d.orders[0]),d=>d.products[0].stockOnHand=-1,d=>d.source.asOf='2026-12-11T08:00:00+05:30',d=>d.orders[0].timeline.reverse()];
  for(const mutate of mutations){const invalid=structuredClone(data);mutate(invalid);assert.throws(()=>validateData(invalid),/Invalid dataset/);}
});

test('empty order data produces zero cash and no invented customer activity', () => {
  const empty=structuredClone(data);empty.orders=[];validateData(empty);
  const summary=summarize(empty);
  assert.equal(summary.orders,0);assert.equal(summary.netCashPaise,0);assert.equal(summary.returningCustomers,0);
  assert.ok(chartSeries(empty,[]).every(bucket=>bucket.netCashPaise===0));
  assert.equal(inventory(empty).length,5); // separate supplied stock snapshot remains meaningful
  assert.equal(deliveryState(data.orders.find(o=>o.status==='returned'),data),null);
});

test('CSV uses decimal INR, every selected row, robust quoting and formula neutralization', () => {
  const returned=data.orders.filter(o=>o.status==='returned');
  const csv=toCsv(data,returned);
  assert.equal(csv.split('\r\n').filter(Boolean).length,21);
  assert.ok(csv.includes('"1048.10"'));
  assert.ok(csv.includes('"Refunded (INR)"'));
  const unsafe=structuredClone(data);unsafe.customers.find(c=>c.id===unsafe.orders[0].customerId).name='  =CMD(),"quoted"';
  assert.ok(toCsv(unsafe,[unsafe.orders[0]]).includes('"\'  =CMD(),""quoted"""'));
  assert.equal(escapeHtml('<img onerror="x">&'),'&lt;img onerror=&quot;x&quot;&gt;&amp;');
});
