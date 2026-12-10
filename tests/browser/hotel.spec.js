import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function openDesk(page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Today’s arrivals' })).toBeVisible();
}

async function assignRoom(page, name) {
  const risk = page.locator('[data-priority-room="204"]');
  await risk.getByRole('button', { name: /Assign cleaning|Change assignee/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Ready by 3:00 PM')).toBeVisible();
  await dialog.getByRole('radio', { name: new RegExp(name) }).check();
  await dialog.getByRole('button', { name: /Assign task|Save assignment/ }).click();
  await expect(dialog).toBeHidden();
  await expect(risk.getByText(name)).toBeVisible();
  await expect(risk.getByRole('button', { name: 'Change assignee' })).toBeFocused();
}

test('an urgent arrival becomes a staff task and completing it updates the desk', async ({ page }) => {
  await openDesk(page);
  await assignRoom(page, 'Asha Menon');
  await page.getByLabel('View as').selectOption('asha');
  await expect(page.getByRole('heading', { name: 'My tasks' })).toBeVisible();
  const task = page.locator('[data-staff-task="204"]');
  await expect(task.getByText('Priority', { exact: true })).toBeVisible();
  await task.getByRole('button', { name: /Start cleaning/ }).click();
  await expect(task.getByText('In progress')).toBeVisible();
  await task.getByRole('button', { name: /Mark room ready/ }).click();
  await expect(page.locator('#completed').getByText('Room 204 is ready')).toBeVisible();

  await page.reload();
  await expect(page.locator('#completed').getByText('Room 204 is ready')).toBeVisible();
  await page.getByLabel('View as').selectOption('front-desk');
  await expect(page.locator('[data-priority-room="204"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Room 204, Ready', exact: true })).toBeVisible();
  await expect(page.locator('[data-manager-task="204"]').getByText('Complete', { exact: true })).toBeVisible();

  const mobileNav = page.getByRole('button', { name: 'Open navigation' });
  if (await mobileNav.isVisible()) await mobileNav.click();
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset demo', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Room 204, Needs cleaning', exact: true })).toBeVisible();
  await expect(page.locator('[data-priority-room="204"]').getByRole('button', { name: 'Assign cleaning' })).toBeVisible();
});

test('reassignment moves the task to the other person and preserves one owner', async ({ page }) => {
  await openDesk(page);
  await assignRoom(page, 'Asha Menon');
  await assignRoom(page, 'Riya Shah');
  await page.getByLabel('View as').selectOption('asha');
  await expect(page.locator('[data-staff-task="204"]')).toHaveCount(0);
  await page.getByLabel('View as').selectOption('riya');
  await expect(page.locator('[data-staff-task="204"] .staff-task-meta').getByText('Assigned')).toBeVisible();
});

test('order of arrivals, floor filtering, and room details are accessible by keyboard', async ({ page }) => {
  await openDesk(page);
  const schedule = page.getByRole('region', { name: 'Arrival schedule' });
  await schedule.getByRole('button', { name: 'At risk', exact: true }).press('Enter');
  await expect(schedule.getByRole('button', { name: 'At risk', exact: true })).toBeFocused();
  await expect(schedule.getByRole('row').filter({ hasText: 'Ananya Rao' })).toBeVisible();
  await expect(schedule.getByText('Sameer Malhotra')).toHaveCount(0);
  await page.getByLabel('Filter room floor').selectOption('2');
  await expect(page.locator('.room-chip')).toHaveCount(10);
  const room = page.getByRole('button', { name: 'Room 204, Needs cleaning', exact: true });
  await room.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Room 204' });
  await expect(dialog.getByText('Ananya Rao · 3:00 PM')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(room).toBeFocused();
});

test('loading errors offer retry and successful retry shows the desk', async ({ page }) => {
  await page.route('**/hotel.json', route => route.fulfill({ status: 503, body: 'unavailable' }), { times: 1 });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('We couldn’t load the hotel data.');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Today’s arrivals' })).toBeVisible();
});

test('the desk and assignment dialog pass accessibility checks', async ({ page }) => {
  await openDesk(page);
  const check = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const desk = await check();
  expect(desk.violations).toEqual([]);
  await page.locator('[data-priority-room="204"]').getByRole('button', { name: 'Assign cleaning' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const dialog = await check();
  expect(dialog.violations).toEqual([]);
});

test('the overview fits narrow and wide viewports', async ({ page }, info) => {
  await openDesk(page);
  const widths = info.project.name === 'mobile' ? [320, 390, 768] : [1200, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('narrow navigation starts closed and returns focus on Escape', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'The sidebar is always open on desktop.');
  await openDesk(page);
  const toggle = page.getByRole('button', { name: 'Open navigation' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#sidebar .sidebar-wrapper')).toHaveAttribute('inert', '');
  await toggle.press('Enter');
  await expect(page.locator('#nav-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Close navigation' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
});
