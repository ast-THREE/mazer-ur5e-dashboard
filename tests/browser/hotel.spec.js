import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function openDesk(page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Shift overview' })).toBeVisible();
}

async function revealNavigation(page) {
  const toggle = page.getByRole('button', { name: 'Open navigation' });
  if (await toggle.isVisible()) await toggle.click();
}

async function openSection(page, name) {
  await revealNavigation(page);
  await page.getByRole('navigation', { name: 'Dashboard sections' }).getByRole('link', { name, exact: true }).click();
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
  await expect(page.getByRole('link', { name: /Rooms ready now/ }).locator('strong')).toHaveText('20');
  await page.getByRole('link', { name: '3 arrivals at risk' }).click();
  const arrival = page.getByRole('row').filter({ hasText: 'Ananya Rao' });
  await arrival.getByRole('button', { name: 'Assign cleaning for room 204' }).press('Enter');
  const assignment = page.getByRole('dialog', { name: 'Assign housekeeping' });
  await assignment.getByRole('radio', { name: /Asha Menon/ }).check();
  await assignment.getByRole('button', { name: 'Assign task' }).click();
  await expect(arrival.getByText('Asha Menon')).toBeVisible();
  await expect(arrival.getByRole('button', { name: 'Reassign for room 204' })).toBeFocused();
  await page.getByLabel('View as').selectOption('asha');
  await expect(page.getByRole('heading', { name: 'My tasks' })).toBeVisible();
  const task = page.locator('[data-staff-task="204"]');
  await expect(task.getByText('Priority', { exact: true })).toBeVisible();
  await task.getByRole('button', { name: /Start cleaning/ }).click();
  await expect(task.getByText('In progress')).toBeVisible();
  await task.getByRole('button', { name: /Mark room ready/ }).click();
  await expect(task).toHaveCount(0);
  await page.getByRole('link', { name: /Completed 2/ }).click();
  const completed = page.getByRole('region', { name: 'Completed this shift' });
  await expect(completed.getByText('Room 204 is ready')).toBeVisible();

  await page.reload();
  await expect(completed.getByText('Room 204 is ready')).toBeVisible();
  await page.getByLabel('View as').selectOption('front-desk');
  await expect(page.getByRole('link', { name: /Rooms ready now/ }).locator('strong')).toHaveText('21');
  await expect(page.getByRole('link', { name: '2 arrivals at risk' })).toBeVisible();
  await expect(page.locator('[data-priority-room="204"]')).toHaveCount(0);
  await openSection(page, 'Room board');
  await expect(page.locator('[data-room-count="ready"]')).toHaveText('21');
  await expect(page.getByRole('button', { name: 'Room 204, Ready', exact: true })).toBeVisible();
  await openSection(page, 'Housekeeping');
  await expect(page.getByRole('region', { name: 'Completed', exact: true }).locator('[data-manager-task="204"]')).toBeVisible();

  await revealNavigation(page);
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset demo', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Shift overview' })).toBeVisible();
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

test('the stays page links arrivals, departures, and in-house views with browser history', async ({ page }) => {
  await openDesk(page);
  await page.getByRole('link', { name: '3 arrivals at risk' }).press('Enter');
  await expect(page).toHaveURL(/#\/stays\/arrivals\?filter=risk$/);
  await expect(page.getByRole('heading', { name: 'Stays', level: 1 })).toBeFocused();
  const filters = page.getByRole('navigation', { name: 'Filter arrivals' });
  await expect(filters.getByRole('link', { name: 'At risk' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('table', { name: 'Arrivals' }).locator('tbody tr')).toHaveCount(3);
  await expect(page.getByRole('row').filter({ hasText: 'Ananya Rao' })).toBeVisible();

  await filters.getByRole('link', { name: 'All arrivals' }).press('Enter');
  await expect(filters.getByRole('link', { name: 'All arrivals' })).toBeFocused();
  await expect(page.getByRole('table', { name: 'Arrivals' }).locator('tbody tr')).toHaveCount(12);
  const views = page.getByRole('navigation', { name: 'Stay views' });
  await views.getByRole('link', { name: 'Departures 8' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Vikram Sethi' })).toContainText('Overdue');
  await expect(page.getByRole('row').filter({ hasText: 'Nandini Dutta' })).toContainText('Left 2:15 PM');
  await views.getByRole('link', { name: 'In house 12' }).click();
  await expect(page.getByRole('table', { name: 'In house' }).locator('tbody tr')).toHaveCount(12);
  await page.goBack();
  await expect(page).toHaveURL(/#\/stays\/departures$/);
  await expect(page.getByRole('table', { name: 'Departures' })).toBeVisible();
  await page.reload();
  await expect(views.getByRole('link', { name: 'Departures 8' })).toHaveAttribute('aria-current', 'page');
});

test('the room board retains its floor filter and explains a same-day turnover', async ({ page }) => {
  await openDesk(page);
  await openSection(page, 'Room board');
  await expect(page.getByRole('heading', { name: 'Room board', level: 1 })).toBeFocused();
  await page.getByLabel('Filter room floor').selectOption('2');
  await expect(page).toHaveURL(/#\/rooms\?floor=2$/);
  await page.reload();
  await expect(page.getByLabel('Filter room floor')).toHaveValue('2');
  await expect(page.locator('.room-chip')).toHaveCount(10);
  const room = page.getByRole('button', { name: 'Room 209, Cleaning', exact: true });
  await room.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Room 209' });
  await expect(dialog.getByText('2:15 PM · Nandini Dutta')).toBeVisible();
  await expect(dialog.getByText('Eva D’Souza · 3:20 PM')).toBeVisible();
  await expect(dialog.getByText('3:35 PM', { exact: true })).toBeVisible();
  await expect(dialog.getByText('Cleaning is estimated to finish 15 min after arrival.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(room).toBeFocused();
});

test('Front Desk logs room service and Guest Services delivers it back to the stay', async ({ page }) => {
  await openDesk(page);
  await openSection(page, 'Stays');
  await page.getByRole('link', { name: 'In house 12' }).click();
  await page.getByRole('searchbox', { name: 'Find a guest, room or booking' }).fill('Room 103');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('table', { name: 'In house' }).locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'View stay for Ishan Shah' }).click();
  const stay = page.getByRole('dialog', { name: 'Ishan Shah' });
  const newRequest = stay.getByRole('button', { name: 'New request' });
  await newRequest.click();
  const form = page.getByRole('dialog', { name: 'New guest request' });
  await form.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(stay).toBeVisible();
  await expect(newRequest).toBeFocused();
  await newRequest.click();
  await expect(form.getByLabel('Room and guest')).toHaveValue('MH-4421');
  await form.getByRole('button', { name: 'Create request' }).click();
  await expect(form.getByRole('alert')).toContainText('Add at least one menu item');
  await expect(form.getByRole('alert')).toBeFocused();
  await form.getByLabel('Masala chai quantity').fill('2');
  await form.getByLabel('Grilled paneer sandwich quantity').fill('1');
  await form.getByLabel('Order note (optional)').fill('Sugar on the side.');
  await expect(form.locator('#request-menu-total')).toHaveText('₹485');
  await form.getByRole('button', { name: 'Create request' }).click();
  await expect(stay.getByRole('button', { name: 'View request GR-107' })).toBeVisible();
  await stay.getByRole('button', { name: 'Done' }).click();

  await openSection(page, 'Guest requests');
  await page.getByRole('button', { name: 'Assign request GR-107' }).click();
  const detail = page.getByRole('dialog', { name: 'Room service' });
  await expect(detail.getByText('Sugar on the side.')).toBeVisible();
  await detail.getByLabel('Assign to').selectOption('neha');
  await detail.getByRole('button', { name: 'Save assignment' }).click();
  await expect(detail.getByText('Assigned to Neha Joshi')).toBeVisible();
  await detail.getByRole('button', { name: 'Done' }).click();
  await page.getByLabel('View as').selectOption('neha');
  const ticket = page.locator('[data-ticket="GR-107"]');
  await expect(ticket.getByText('2 × Masala chai, 1 × Grilled paneer sandwich')).toBeVisible();
  await ticket.getByRole('button', { name: /Start request/ }).click();
  await expect(ticket.getByText('In progress', { exact: true })).toBeVisible();
  await ticket.getByRole('button', { name: /Mark delivered/ }).click();
  await expect(ticket).toHaveCount(0);
  await page.getByRole('link', { name: 'Completed 3' }).click();
  await page.reload();
  await expect(ticket.getByText('Delivered', { exact: true })).toBeVisible();

  await page.getByLabel('View as').selectOption('front-desk');
  await openSection(page, 'Room board');
  await page.getByRole('button', { name: 'Room 103, Occupied' }).click();
  const room = page.getByRole('dialog', { name: 'Room 103' });
  await expect(room.getByRole('region', { name: 'Guest request history' }).getByText('Delivered')).toBeVisible();
  const history = room.getByRole('button', { name: 'View request GR-107' });
  await history.click();
  await detail.getByRole('button', { name: 'Done' }).click();
  await expect(history).toBeFocused();
});

test('checkout updates occupancy and supports a new routine housekeeping assignment', async ({ page }) => {
  await openDesk(page);
  await page.getByRole('link', { name: /Departures remaining/ }).click();
  await page.getByRole('button', { name: 'View stay for Vikram Sethi' }).click();
  const stay = page.getByRole('dialog', { name: 'Vikram Sethi' });
  await stay.getByRole('button', { name: 'Check out', exact: true }).click();
  const checkout = page.getByRole('dialog', { name: 'Confirm checkout' });
  await expect(checkout.getByText('Vikram Sethi · Room 310')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Shift overview' })).toBeVisible();
  await expect(stay).toBeHidden();
  await expect(checkout).toBeHidden();
  await page.getByRole('link', { name: /Departures remaining/ }).click();
  await page.getByRole('button', { name: 'View stay for Vikram Sethi' }).click();
  await stay.getByRole('button', { name: 'Check out', exact: true }).click();
  await checkout.getByRole('button', { name: 'Confirm checkout' }).click();
  await expect(stay.getByText('2:40 PM', { exact: true })).toBeVisible();
  await expect(stay.getByRole('button', { name: 'Check out', exact: true })).toBeHidden();
  await stay.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Vikram Sethi' })).toContainText('Checked out');
  await expect(page.getByRole('link', { name: 'In house 11' })).toBeVisible();

  await openSection(page, 'Room board');
  await page.getByRole('button', { name: 'Room 310, Needs cleaning' }).click();
  const room = page.getByRole('dialog', { name: 'Room 310' });
  await expect(room.getByText('2:40 PM · Vikram Sethi')).toBeVisible();
  await room.getByRole('button', { name: 'Assign cleaning' }).click();
  const assignment = page.getByRole('dialog', { name: 'Assign housekeeping' });
  await expect(assignment.getByText('Routine room turnover')).toBeVisible();
  await assignment.getByRole('radio', { name: /Asha Menon/ }).check();
  await assignment.getByRole('button', { name: 'Assign task' }).click();
  await expect(room.getByText('Asha Menon', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Room 310, Needs cleaning' })).toBeVisible();
  await page.getByLabel('View as').selectOption('asha');
  await expect(page.getByRole('heading', { name: 'Clean room 310' })).toBeVisible();
});

test('loading errors offer retry and successful retry shows the desk', async ({ page }) => {
  await page.route('**/hotel.json', route => route.fulfill({ status: 503, body: 'unavailable' }), { times: 1 });
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('We couldn’t load the hotel data.');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Shift overview' })).toBeVisible();
});

test('the hotel screens and assignment dialog pass accessibility checks', async ({ page }) => {
  await openDesk(page);
  const check = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect((await check()).violations).toEqual([]);
  await page.locator('[data-priority-room="204"]').getByRole('button', { name: 'Assign cleaning' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect((await check()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  for (const name of ['Stays', 'Room board', 'Housekeeping', 'Guest requests']) {
    await openSection(page, name);
    expect((await check()).violations).toEqual([]);
  }
  await page.getByRole('button', { name: 'New request' }).click();
  expect((await check()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByLabel('View as').selectOption('neha');
  expect((await check()).violations).toEqual([]);
  await page.getByLabel('View as').selectOption('asha');
  expect((await check()).violations).toEqual([]);
});

test('each screen fits narrow and wide viewports', async ({ page }, info) => {
  const widths = info.project.name === 'mobile' ? [320, 390, 768] : [1200, 1440];
  const screens = [
    ['overview', 'Shift overview'], ['stays/departures', 'Stays'], ['rooms', 'Room board'],
    ['housekeeping', 'Housekeeping'], ['my-tasks/riya', 'My tasks'], ['requests', 'Guest requests'],
    ['my-requests/neha', 'My requests'],
  ];
  for (const [route, heading] of screens) {
    await page.goto('/#/' + route);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), route + ' at ' + width).toBe(true);
    }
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
