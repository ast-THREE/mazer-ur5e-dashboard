import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
const fixture = JSON.parse(readFileSync(new URL('../../src/static/data.json', import.meta.url)));

test.beforeEach(async ({ page }) => {
  page.pageErrors = [];
  page.on('pageerror', error => page.pageErrors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#dashboard')).toBeVisible();
});
test.afterEach(async ({ page }) => { expect(page.pageErrors).toEqual([]); });

test('JSON metrics, scenario cycle and accessible chart data', async ({ page }) => {
  await expect(page.locator('#metric-orders')).toHaveText('4');
  await expect(page.locator('#metric-items')).toHaveText('9');
  await expect(page.locator('#metric-error')).toContainText('1.73');
  for (const [id, duration] of [['shifted','103.5'], ['split','104.2'], ['nominal','89.2']]) {
    await page.locator(`[data-scenario="${id}"]`).click();
    await expect(page.locator('#execution-total')).toContainText(duration);
    await expect(page.locator('#quality-result')).toHaveText('3 / 3 within limit');
    await expect(page.locator('#chart-data-body tr')).toHaveCount(3);
  }
  await page.getByText('View chart data', {exact:true}).click();
  await expect(page.locator('#chart-data-body')).toContainText('18.175 s');
  await page.getByRole('button', {name:'Reload data'}).click();
  await expect(page.locator('#loaded-label')).toHaveText('Local JSON loaded');
});

test('combined filtering, no results, sorting and pagination', async ({ page }) => {
  await page.locator('#scenario-filter').selectOption('split');
  await page.locator('#status-filter').selectOption('completed');
  await expect(page.locator('#orders-body tr')).toHaveCount(2);
  await page.locator('#order-search').fill('Cereal box');
  await expect(page.locator('#orders-body tr')).toHaveCount(1);
  await expect(page.locator('#orders-body')).toContainText('two-items');
  await page.locator('#order-search').fill('nothing-matches');
  await expect(page.getByText('No matching records',{exact:true})).toBeVisible();
  await expect(page.locator('#export-button')).toBeDisabled();
  await page.getByRole('button', {name:'Clear filters'}).click();
  await expect(page.locator('#table-summary')).toHaveText('Showing 1–5 of 16 records');
  await page.getByRole('button', {name:'Next order page'}).click();
  await expect(page.locator('#page-label')).toHaveText('2 / 4');
  await page.getByRole('button', {name:'Previous order page'}).click();
  await expect(page.locator('#page-label')).toHaveText('1 / 4');
  await page.getByRole('button', {name:'Sort orders oldest first'}).click();
  await expect(page.locator('.order-id').first()).toHaveText('single-item');
  await page.getByRole('button', {name:'Sort orders newest first'}).click();
  await expect(page.locator('.order-id').first()).toHaveText('retail-demo');
});

test('replay and completed details stay distinct, with focus restored', async ({ page }) => {
  const replay = page.getByRole('button', {name:'View retail-demo rejected details',exact:true});
  await replay.click();
  await expect(page.locator('#details-modal')).toBeFocused();
  await expect(page.locator('#details-title')).toHaveText('retail-demo · Rejected');
  await expect(page.locator('#details-body')).toContainText('order_id already accepted');
  await expect(page.locator('.event-timeline li')).toHaveCount(1);
  await page.getByRole('button', {name:'Close details',exact:true}).click();
  await expect(replay).toBeFocused();
  await page.getByRole('button', {name:'View retail-demo completed details',exact:true}).click();
  await expect(page.locator('#details-modal')).toBeFocused();
  await expect(page.locator('#details-body')).toContainText('89.194 s');
  await expect(page.locator('#details-body')).toContainText('1.886 mm');
  await expect(page.locator('.event-timeline li').last()).toContainText('Completed');
  await page.keyboard.press('Escape');
  await expect(page.locator('#details-modal')).not.toBeVisible();
});

test('CSV exports every filtered record rather than only its first page', async ({ page }) => {
  await page.locator('#status-filter').selectOption('rejected');
  const downloaded = page.waitForEvent('download');
  await page.locator('#export-button').click();
  const download = await downloaded;
  const csv = readFileSync(await download.path(), 'utf8');
  expect(csv.split('\r\n').filter(Boolean)).toHaveLength(12);
  expect(csv).toContain('order_id already accepted');
  expect(download.suggestedFilename()).toBe('ur5e-recorded-orders.csv');
  await expect(page.locator('#toast-message')).toContainText('11 records');
});

test('themes persist, all regions fit, and light/dark states pass accessibility checks', async ({ page }, info) => {
  for (const mode of ['light','dark']) {
    if (mode === 'dark') await page.getByRole('button', {name:'Switch to dark theme'}).click();
    await expect(page.locator('html')).toHaveAttribute('data-bs-theme',mode);
    await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
    const result = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect(result.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:`artifacts/screenshots/${info.project.name}-${mode}.png`,fullPage:true});
  }
  await page.reload();
  await expect(page.getByRole('button',{name:'Switch to light theme'})).toBeVisible();
  await page.getByRole('button',{name:'Switch to light theme'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-bs-theme','light');
  for (const width of [320,768,1440]) {
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('fetch and malformed-data failures recover through the retry button', async ({ page }) => {
  await page.route('**/data.json', route => route.fulfill({status:503,body:'Unavailable'}));
  await page.getByRole('button',{name:'Reload data'}).click();
  await expect(page.locator('#load-error')).toBeVisible();
  await expect(page.locator('#dashboard')).not.toBeVisible();
  await page.unroute('**/data.json');
  await page.getByRole('button',{name:'Try again'}).click();
  await expect(page.locator('#dashboard')).toBeVisible();
  await page.route('**/data.json', route => route.fulfill({json:{schemaVersion:99}}));
  await page.getByRole('button',{name:'Reload data'}).click();
  await expect(page.locator('#error-message')).toContainText('Invalid dataset');
  await page.unroute('**/data.json');
  await page.getByRole('button',{name:'Try again'}).click();
  await expect(page.locator('#metric-items')).toHaveText('9');
});

test('empty JSON dataset has zero metrics and no invented records', async ({ page }) => {
  await page.route('**/data.json', route => route.fulfill({json:{...fixture,scenarios:[]}}));
  await page.getByRole('button',{name:'Reload data'}).click();
  await expect(page.locator('#empty-dataset')).toBeVisible();
  await expect(page.locator('#metric-items')).toHaveText('0');
  await expect(page.locator('#metric-error')).toHaveText('—');
  await expect(page.locator('#scenario-tabs button')).toHaveCount(0);
  await expect(page.locator('#table-summary')).toHaveText('0 matching records');
});

test('sources modal and keyboard paths work on desktop and mobile', async ({ page }, info) => {
  if (info.project.name === 'mobile') {
    await page.setViewportSize({width:320,height:812});
    const trigger = page.locator('.burger-btn');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded','true');
    await expect(page.getByRole('button',{name:'Close navigation'})).toBeFocused();
    expect(await page.locator('.brand').evaluate(el => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.brand')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.mazer-credit a')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.brand')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button',{name:'Close navigation'})).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute('aria-expanded','false');
    await trigger.click();
    await page.getByRole('button',{name:'Sources & method',exact:true}).click();
  } else {
    await page.getByRole('button',{name:'About this data',exact:true}).click();
  }
  await expect(page.locator('#source-modal')).toBeFocused();
  await expect(page.locator('#source-modal')).toContainText('No separate layout or dataset was supplied');
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await expect(page.locator('#source-modal')).not.toBeVisible();
  if (info.project.name === 'mobile') await expect(page.locator('.burger-btn')).toBeFocused();
});


test('both modals pass accessibility checks in both themes and the timeline scrolls by keyboard', async ({ page }, info) => {
  test.setTimeout(60000);
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.getByRole('button', {name:'Switch to dark theme'}).click();
    if (info.project.name === 'mobile') {
      await page.getByRole('button', {name:'Open navigation',exact:true}).click();
      await page.getByRole('button', {name:'Sources & method',exact:true}).click();
    } else await page.getByRole('button', {name:'About this data',exact:true}).click();
    await expect(page.locator('#source-modal')).toBeFocused();
    await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
    const sourceResult = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect(sourceResult.violations).toEqual([]);
    for (let step = 0; step < 4; step++) await page.keyboard.press('Tab');
    await expect(page.getByRole('link', {name:'Download JSON'})).toBeFocused();
    await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
    const focusedResult = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect(focusedResult.violations).toEqual([]);
    await page.screenshot({path:`artifacts/screenshots/source-${info.project.name}-${theme}-keyboard.png`});
    if (theme === 'dark') await page.keyboard.press('Escape');
    else await page.getByRole('button', {name:'Done',exact:true}).click();
    await expect(page.locator('#source-modal')).not.toBeVisible();
    if (info.project.name === 'mobile') await expect(page.locator('.burger-btn')).toBeFocused();
    await page.getByRole('button', {name:'View retail-demo completed details',exact:true}).click();
    await expect(page.locator('#details-modal')).toBeFocused();
    await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
    const detailsResult = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    expect(detailsResult.violations).toEqual([]);
    // Modal focus starts on its root, then Close, then the labeled scroll region.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', {name:'Close order details',exact:true})).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('#details-body')).toBeFocused();
    await page.keyboard.press('PageDown');
    await expect.poll(() => page.locator('#details-body').evaluate(el => el.scrollTop)).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('#details-modal')).not.toBeVisible();
  }
});
