import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
const fixture = JSON.parse(readFileSync(new URL('../../src/static/commerce-data.json', import.meta.url)));
const currency = value => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:2}).format(value/100);
const settled = page => page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
const longOrder = [...fixture.orders].sort((a,b)=>(b.timeline.length*4+b.lineItems.length)-(a.timeline.length*4+a.lineItems.length))[0];
async function openOrder(page, order) {
  await page.locator('#order-search').fill(order.id);
  await page.getByRole('button',{name:`View ${order.id} details`,exact:true}).click();
  await expect(page.locator('#details-modal')).toBeFocused();
}
async function closeOrder(page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('#details-modal')).not.toBeVisible();
}

test.beforeEach(async ({page}) => {
  page.pageErrors=[];
  page.on('pageerror',error=>page.pageErrors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#dashboard')).toBeVisible();
  await expect(page.locator('#refresh-button')).toBeEnabled();
});
test.afterEach(async ({page}) => { expect(page.pageErrors).toEqual([]); });

test('fictional source, reconciled metrics and all six status counts',async({page})=>{
  await expect(page).toHaveTitle('Store overview · Alder & Loom');
  await expect(page.locator('.dataset-notice')).toContainText('Fictional commerce data');
  await expect(page.locator('#metric-net')).toHaveText('₹5,73,990.35');
  await expect(page.locator('#metric-orders')).toHaveText('342');
  await expect(page.locator('#metric-customers')).toHaveText('73');
  await expect(page.locator('#metric-refunds')).toHaveText('₹37,324.00');
  for(const [status,count] of Object.entries({pending:2,processing:6,shipped:12,delivered:288,returned:20,cancelled:14})) await expect(page.locator(`[data-status="${status}"] strong`)).toHaveText(String(count));
  await expect(page.locator('body')).not.toContainText('UR5e');
  await expect(page.locator('#period-label')).toContainText('12 Sept 2026');
});

test('periods anchor to the snapshot even when the host clock is in the future',async({page})=>{
  await page.clock.setFixedTime(new Date('2036-05-01T10:00:00Z'));
  for(const [period,orders,net,returning] of [['30','127','₹1,88,489.35','37'],['7','30','₹33,994.60','9'],['all','342','₹5,73,990.35','73']]) {
    await page.locator('#period-filter').selectOption(period);
    await expect(page.locator('#metric-orders')).toHaveText(orders);
    await expect(page.locator('#metric-net')).toHaveText(net);
    await expect(page.locator('#metric-customers')).toHaveText(returning);
    await expect(page.locator('#stock-alert-count')).toHaveText('5 alerts');
  }
  await page.locator('#period-filter').selectOption('7');
  await expect(page.locator('#period-label')).toContainText('4 Dec 2026 – 10 Dec 2026');
  await page.reload();
  await expect(page.locator('#snapshot-label')).toHaveText('Snapshot 11 Dec 2026 IST');
});

test('chart modes and accessible buckets track the selected order cohort',async({page})=>{
  await expect(page.locator('#chart-data-body tr')).toHaveCount(13);
  await page.locator('[data-chart-mode="orders"]').click();
  await expect(page.locator('#chart-total')).toHaveText('342 orders');
  await expect(page.locator('#trend-title')).toHaveText('Orders by placement date');
  await page.locator('#period-filter').selectOption('7');
  await expect(page.locator('#chart-data-body tr')).toHaveCount(7);
  await page.getByText('View chart data',{exact:true}).click();
  await expect(page.locator('#chart-caption')).toBeVisible();
  await page.locator('[data-chart-mode="net"]').click();
  await expect(page.locator('#chart-total')).toHaveText('₹33,994.60');
});

test('combined filters, joined search, pagination, sorting and no-results reset',async({page})=>{
  await page.locator('#channel-filter').selectOption('online_store');
  await page.locator('#status-filter').selectOption('delivered');
  await page.locator('#payment-filter').selectOption('paid');
  const expected=fixture.orders.filter(o=>o.channel==='online_store'&&o.status==='delivered'&&o.paymentStatus==='paid');
  await expect(page.locator('#order-count')).toHaveText(String(expected.length));
  const customer=fixture.customers.find(c=>c.id===expected[0].customerId);
  await page.locator('#order-search').fill(customer.name);
  await expect(page.locator('#orders-body')).toContainText(customer.name);
  await page.locator('#order-search').fill('nothing-matches');
  await expect(page.getByText('No matching orders',{exact:true})).toBeVisible();
  await expect(page.locator('#export-button')).toBeDisabled();
  await page.getByRole('button',{name:'Clear filters',exact:true}).click();
  await expect(page.locator('#table-summary')).toHaveText('Showing 1–5 of 342 orders');
  await page.getByRole('button',{name:'Next order page'}).click();
  await expect(page.locator('#page-label')).toHaveText('2 / 69');
  await page.getByRole('button',{name:'Previous order page'}).click();
  await page.getByRole('button',{name:'Sort orders oldest first'}).click();
  await expect(page.locator('.order-id').first()).toHaveText('AL-26001');
  await page.getByRole('button',{name:'Sort orders newest first'}).click();
  await expect(page.locator('.order-id').first()).toHaveText('AL-26342');
  await page.getByRole('button',{name:'Next order page'}).click();
  await page.locator('#period-filter').selectOption('7');
  await expect(page.locator('#page-label')).toHaveText('1 / 6');
});

test('six order status paths show joined items, payment arithmetic and timelines',async({page})=>{
  for(const status of ['pending','processing','shipped','delivered','returned','cancelled']) {
    const order=fixture.orders.find(o=>o.status===status);
    await openOrder(page,order);
    await expect(page.locator('#details-body')).toContainText(fixture.customers.find(c=>c.id===order.customerId).name);
    await expect(page.locator('[data-money="total"]')).toHaveText(currency(order.totalPaise));
    await expect(page.locator('[data-money="paid"]')).toHaveText(currency(order.paidPaise));
    await expect(page.locator('[data-money="refunded"]')).toHaveText('−'+currency(order.refundedPaise));
    await expect(page.locator('[data-money="net"]')).toHaveText(currency(order.paidPaise-order.refundedPaise));
    await expect(page.locator('.event-timeline li')).toHaveCount(order.timeline.length);
    await closeOrder(page);
    await expect(page.getByRole('button',{name:`View ${order.id} details`,exact:true})).toBeFocused();
  }
});

test('refund-pending, refunded cancellation and unpaid shipped COD stay distinct',async({page},info)=>{
  const pending=fixture.orders.find(o=>o.paymentStatus==='refund_pending');
  await openOrder(page,pending);
  await expect(page.locator('.refund-note')).toContainText('Refund pending: ₹1,048.10');
  await expect(page.locator('[data-money="refunded"]')).toHaveText('−₹0.00');
  await expect(page.locator('[data-money="net"]')).toHaveText('₹1,048.10');
  await page.screenshot({path:`artifacts/screenshots/refund-pending-${info.project.name}.png`});
  await closeOrder(page);
  const cancelled=fixture.orders.find(o=>o.status==='cancelled'&&o.paymentStatus==='refunded');
  await openOrder(page,cancelled);
  await expect(page.locator('[data-money="net"]')).toHaveText('₹0.00');
  await expect(page.locator('.event-timeline')).toContainText('Refund issued');
  await closeOrder(page);
  const cod=fixture.orders.find(o=>o.status==='shipped'&&o.paymentMethod==='cash_on_delivery');
  await openOrder(page,cod);
  await expect(page.locator('#details-body')).toContainText('Cash on delivery');
  await expect(page.locator('#details-body')).toContainText('Payment pending');
  await expect(page.locator('[data-money="paid"]')).toHaveText('₹0.00');
  await closeOrder(page);
});

test('fulfilment shortcuts and inventory stock filters preserve their scopes',async({page})=>{
  await page.locator('[data-status="shipped"]').click();
  await expect(page.locator('#status-filter')).toHaveValue('shipped');
  await expect(page.locator('#order-count')).toHaveText('12');
  await page.locator('[data-status="shipped"]').click();
  await expect(page.locator('#status-filter')).toHaveValue('all');
  await expect(page.locator('.inventory-item')).toHaveCount(5);
  for(const [filter,count] of [['low',4],['out',1],['all',16],['attention',5]]){
    await page.locator('#stock-filter').selectOption(filter);
    await expect(page.locator('.inventory-item')).toHaveCount(count);
  }
  await page.locator('#period-filter').selectOption('7');
  await expect(page.locator('.inventory-item')).toHaveCount(5);
  await expect(page.locator('#stock-summary')).toHaveText('4 low · 1 out');
});

test('CSV exports the whole filtered cohort and JSON downloads the provided fixture',async({page})=>{
  await page.locator('#status-filter').selectOption('returned');
  const csvPromise=page.waitForEvent('download');
  await page.locator('#export-button').click();
  const download=await csvPromise;
  const csv=readFileSync(await download.path(),'utf8');
  expect(download.suggestedFilename()).toBe('alder-loom-orders.csv');
  expect(csv.split('\r\n').filter(Boolean)).toHaveLength(21);
  expect(csv).toContain('"1048.10"');
  expect(csv).toContain('Net cash (INR)');
  await expect(page.locator('#toast-message')).toContainText('20 orders');
  if(await page.locator('.notice-link').isVisible()) await page.getByRole('button',{name:'About this data'}).click();
  else {await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.getByRole('button',{name:'Data & definitions',exact:true}).click();}
  await expect(page.locator('#source-modal')).toBeFocused();
  const jsonPromise=page.waitForEvent('download');
  await page.getByRole('link',{name:'Download JSON'}).click();
  const json=await jsonPromise;
  expect(JSON.parse(readFileSync(await json.path(),'utf8'))).toEqual(fixture);
  await page.keyboard.press('Escape');
});

test('themes persist, accessible initial states and all supported widths fit',async({page},info)=>{
  for(const theme of ['light','dark']) {
    if(theme==='dark')await page.getByRole('button',{name:'Switch to dark theme'}).click();
    await settled(page);
    const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect(scan.violations).toEqual([]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:`artifacts/screenshots/${info.project.name}-${theme}.png`,fullPage:true});
  }
  await page.reload();
  await expect(page.getByRole('button',{name:'Switch to light theme'})).toBeVisible();
  await page.getByRole('button',{name:'Switch to light theme'}).click();
  for(const width of [320,768,1440]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});

test('reload preserves choices; HTTP and schema errors recover without stale data',async({page})=>{
  await page.locator('#period-filter').selectOption('7');
  await page.locator('#status-filter').selectOption('shipped');
  await page.locator('#stock-filter').selectOption('out');
  await page.locator('[data-chart-mode="orders"]').click();
  await page.getByRole('button',{name:'Reload data',exact:true}).click();
  await expect(page.locator('#refresh-button')).toBeEnabled();
  await expect(page.locator('#period-filter')).toHaveValue('7');
  await expect(page.locator('#order-count')).toHaveText('12');
  await expect(page.locator('.inventory-item')).toHaveCount(1);
  await expect(page.locator('#chart-total')).toHaveText('30 orders');
  await page.route('**/commerce-data.json',route=>route.fulfill({status:503,body:'Unavailable'}));
  await page.getByRole('button',{name:'Reload data',exact:true}).click();
  await expect(page.locator('#load-error')).toBeVisible();
  await expect(page.locator('#dashboard')).not.toBeVisible();
  for (const theme of ['light','dark']) {
    if(theme==='dark') await page.getByRole('button',{name:'Switch to dark theme'}).click();
    await settled(page);
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
  }
  await page.unroute('**/commerce-data.json');
  await page.getByRole('button',{name:'Try again'}).click();
  await expect(page.locator('#dashboard')).toBeVisible();
  await page.route('**/commerce-data.json',route=>route.fulfill({json:{schemaVersion:1}}));
  await page.getByRole('button',{name:'Reload data',exact:true}).click();
  await expect(page.locator('#error-message')).toContainText('Invalid dataset');
  await page.unroute('**/commerce-data.json');
  await page.getByRole('button',{name:'Try again'}).click();
  await expect(page.locator('#metric-net')).toHaveText('₹33,994.60');
});

test('empty orders show zero money and activity, with inventory kept as a separate snapshot',async({page})=>{
  await page.route('**/commerce-data.json',route=>route.fulfill({json:{...fixture,orders:[]}}));
  await page.getByRole('button',{name:'Reload data',exact:true}).click();
  await expect(page.locator('#empty-dataset')).toBeVisible();
  await expect(page.locator('#metric-net')).toHaveText('₹0.00');
  await expect(page.locator('#metric-orders')).toHaveText('0');
  await expect(page.locator('#metric-customers')).toHaveText('0');
  await expect(page.locator('#table-summary')).toHaveText('0 matching orders');
  await expect(page.locator('.inventory-item')).toHaveCount(5);
  for (const theme of ['light','dark']) {
    if(theme==='dark') await page.getByRole('button',{name:'Switch to dark theme'}).click();
    await settled(page);
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
  }
});

test('narrow mobile navigation traps focus, closes by Escape and restores after sources',async({page},info)=>{
  if(info.project.name==='mobile'){
    await page.setViewportSize({width:320,height:812});
    const trigger=page.locator('.burger-btn');
    await trigger.click();await settled(page);
    await expect(page.getByRole('button',{name:'Close navigation'})).toBeFocused();
    expect(await page.locator('.brand').evaluate(el=>el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
    await page.screenshot({path:'artifacts/screenshots/mobile-320-navigation.png'});
    await page.keyboard.press('Shift+Tab');await expect(page.locator('.brand')).toBeFocused();
    await page.keyboard.press('Shift+Tab');await expect(page.locator('.mazer-credit a')).toBeFocused();
    await page.keyboard.press('Tab');await expect(page.locator('.brand')).toBeFocused();
    await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
    await trigger.click();await page.getByRole('button',{name:'Data & definitions',exact:true}).click();
  }else await page.getByRole('button',{name:'About this data'}).click();
  await expect(page.locator('#source-modal')).toBeFocused();
  await expect(page.locator('#source-summary')).toContainText('342 orders, 251 customers and 16 products');
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await expect(page.locator('#source-modal')).not.toBeVisible();
  if(info.project.name==='mobile')await expect(page.locator('.burger-btn')).toBeFocused();
});

test('both modals and focused download pass axe; long order details scroll by keyboard',async({page},info)=>{
  test.setTimeout(60000);
  for(const theme of ['light','dark']){
    if(theme==='dark')await page.getByRole('button',{name:'Switch to dark theme'}).click();
    if(info.project.name==='mobile'){await page.getByRole('button',{name:'Open navigation',exact:true}).click();await page.getByRole('button',{name:'Data & definitions',exact:true}).click();}
    else await page.getByRole('button',{name:'About this data'}).click();
    await expect(page.locator('#source-modal')).toBeFocused();await settled(page);
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
    for(let i=0;i<4;i++)await page.keyboard.press('Tab');
    await expect(page.getByRole('link',{name:'Download JSON'})).toBeFocused();await settled(page);
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
    await page.screenshot({path:`artifacts/screenshots/source-${info.project.name}-${theme}-keyboard.png`});
    if(theme==='dark')await page.keyboard.press('Escape');else await page.getByRole('button',{name:'Done',exact:true}).click();
    await expect(page.locator('#source-modal')).not.toBeVisible();
    if(info.project.name==='mobile')await expect(page.locator('.burger-btn')).toBeFocused();
    await openOrder(page,longOrder);await settled(page);
    expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
    await page.screenshot({path:`artifacts/screenshots/order-details-${info.project.name}-${theme}.png`});
    await page.keyboard.press('Tab');await expect(page.getByRole('button',{name:'Close order details',exact:true})).toBeFocused();
    await page.keyboard.press('Tab');await expect(page.locator('#details-body')).toBeFocused();
    await page.keyboard.press('PageDown');
    await expect.poll(()=>page.locator('#details-body').evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
    await closeOrder(page);
  }
});
