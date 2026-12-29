import { expect, test, type Page } from '@playwright/test';
import { apiBaseUrl, signIn, webOrigin } from './session';

const TARGETS = '/issue-browser-e2e/targets';
const card = (page: Page, name: string) =>
   page.getByRole('listitem').filter({ has: page.getByRole('heading', { name }) });

async function createTarget(page: Page, name: string, value: string, unit: string) {
   await page.getByRole('button', { name: 'New target' }).click();
   const dialog = page.getByRole('dialog', { name: 'New target' });
   await dialog.getByLabel('Name').fill(name);
   await dialog.getByLabel('Value to reach').fill(value);
   await dialog.getByLabel('Unit').fill(unit);
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog).toBeHidden();
}

async function record(page: Page, name: string, amount: string) {
   await card(page, name).getByRole('button', { name: 'Record result' }).click();
   const dialog = page.getByRole('dialog', { name: `Record a result for “${name}”` });
   await dialog.getByLabel(/^Amount/).fill(amount);
   await dialog.getByLabel('Reason').fill('Acme contract');
   await dialog.getByRole('button', { name: 'Record result' }).click();
   return dialog;
}

test('an owner creates a target, records results and archives it', async ({ page }) => {
   await signIn(page);
   await page.goto(TARGETS);
   await expect(page.getByText('No targets yet')).toBeVisible();
   await createTarget(page, 'Revenue', '1000000', 'VND');

   await expect(await record(page, 'Revenue', '999999')).toBeHidden();
   const revenue = card(page, 'Revenue');
   await expect(revenue.getByText('99%')).toBeVisible();
   await expect(revenue.getByText('1 VND to go')).toBeVisible();
   await expect(await record(page, 'Revenue', '100001')).toBeHidden();
   await expect(revenue.getByText('Reached')).toBeVisible();
   await expect(revenue.getByText('100,000 VND over')).toBeVisible();

   await revenue.getByRole('button', { name: 'History (2)' }).click();
   await revenue.getByRole('button', { name: 'Delete the result of +100,001 VND' }).click();
   await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
   await expect(revenue.getByRole('button', { name: 'History (1)' })).toBeVisible();
   await expect(revenue.getByText('1 VND to go')).toBeVisible();

   await revenue.getByRole('button', { name: 'Actions for Revenue' }).click();
   await page.getByRole('menuitem', { name: 'Archive' }).click();
   await expect(revenue).toBeHidden();
   await page.getByRole('tab', { name: 'Archived' }).click();
   await expect(revenue.getByRole('button', { name: 'Record result' })).toBeHidden();
   await revenue.getByRole('button', { name: 'Actions for Revenue' }).click();
   await page.getByRole('menuitem', { name: 'Restore' }).click();
   await expect(revenue).toBeHidden();
});

test('saving again after a lost response counts the result once', async ({ page }) => {
   await signIn(page);
   await page.goto(TARGETS);
   await createTarget(page, 'Retries', '100', 'deals');

   // The server saves the result, but the browser never hears back.
   await page.route('**/targets/*/entries', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await route.fetch();
      await route.abort();
   });
   const lostResponse = page.waitForEvent('requestfailed');
   const dialog = await record(page, 'Retries', '10');
   await lostResponse;
   await expect(dialog.getByRole('button', { name: 'Record result' })).toBeEnabled();
   await page.unroute('**/targets/*/entries');

   await dialog.getByLabel(/^Amount/).fill('20');
   await dialog.getByRole('button', { name: 'Record result' }).click();
   await expect(page.getByText('Your previous attempt was already saved')).toBeVisible();
   await expect(dialog).toBeHidden();
   await expect(card(page, 'Retries').getByText('10%')).toBeVisible();
});

test('an owner links a group and sets the reminder times', async ({ page, request }) => {
   await signIn(page);
   await page.goto(TARGETS);
   await page.getByRole('button', { name: 'Notifications' }).click();
   const sheet = page.getByRole('dialog', { name: 'Notifications' });
   await expect(sheet.getByText('No Telegram groups connected yet.')).toBeVisible();

   await sheet.getByRole('switch', { name: 'Send reminders' }).click();
   await expect(sheet.getByText('No active group is linked')).toBeVisible();
   await sheet.getByRole('button', { name: 'Remove 09:00' }).click();
   await expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled();
   await sheet.getByLabel('New time').fill('17:30');
   await sheet.getByLabel('New time').press('Enter');
   await sheet.getByLabel('New time').fill('17:30');
   await expect(sheet.getByText('17:30 is already in the list.')).toBeVisible();
   await sheet.getByLabel('New time').fill('08:15');
   await sheet.getByRole('button', { name: 'Add time' }).click();
   await sheet.getByRole('combobox', { name: 'Time zone' }).click();
   await page.getByPlaceholder('Search time zones...').fill('tokyo');
   await page.getByRole('option', { name: 'Asia/Tokyo' }).click();
   await sheet.getByRole('button', { name: 'Save' }).click();
   await expect(page.getByText('Reminders saved')).toBeVisible();

   await sheet.getByRole('button', { name: 'Connect group' }).click();
   const link = page.getByRole('dialog', { name: 'Connect a Telegram group' });
   const command = await link.getByText(/^\/link [A-Z2-9]{8}$/).textContent();
   const linked = await request.post(`${apiBaseUrl}/circle/api/__e2e/telegram/link`, {
      data: {
         code: command!.replace('/link ', ''),
         destinationId: '-1009990002',
         destinationName: 'Sales room',
      },
   });
   expect(await linked.json()).toMatchObject({ success: true, scopeType: 'workspace' });
   await expect(link).toBeHidden();
   await expect(sheet.getByText('Sales room')).toBeVisible();
   await expect(sheet.getByText('No active group is linked')).toBeHidden();
   // The events of target groups cannot be chosen.
   await expect(sheet.getByRole('button', { name: 'Show events for Sales room' })).toBeHidden();

   await page.reload();
   await page.getByRole('button', { name: 'Notifications' }).click();
   await expect(sheet.getByRole('switch', { name: 'Send reminders' })).toBeChecked();
   await expect(sheet.getByRole('combobox', { name: 'Time zone' })).toHaveText('Asia/Tokyo');
   await expect(sheet.getByRole('button', { name: /^Remove \d/ })).toHaveCount(2);
   await sheet.getByRole('button', { name: 'Remove Sales room' }).click();
   await page.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
   await expect(sheet.getByText('No Telegram groups connected yet.')).toBeVisible();
});

test('members only read, guests see nothing', async ({ page }) => {
   await signIn(page, 'member-workspace-only');
   await page.goto(TARGETS);
   await expect(card(page, 'Retries')).toBeVisible();
   await expect(page.getByRole('link', { name: 'Targets' })).toBeVisible();
   await expect(page.getByRole('button', { name: /New target|Notifications/ })).toHaveCount(0);
   await expect(page.getByRole('button', { name: /Record|Actions for Retries/ })).toHaveCount(0);

   await signIn(page, 'member-guest');
   await page.goto(TARGETS);
   await expect(page.getByText("You don't have access to targets")).toBeVisible();
   await expect(page.getByRole('link', { name: 'Targets' })).toHaveCount(0);
});

test('long names and numbers fit a phone, in Vietnamese', async ({ page }) => {
   await signIn(page);
   await page.context().addCookies([{ name: 'locale', value: 'vi', url: webOrigin }]);
   await page.setViewportSize({ width: 375, height: 700 });
   await page.goto(TARGETS);
   await page.getByRole('button', { name: 'Tạo target' }).click();
   const dialog = page.getByRole('dialog', { name: 'Tạo target' });
   const name = 'M'.repeat(80);
   await dialog.getByLabel('Tên').fill(name);
   await dialog.getByLabel('Mức cần đạt').fill('999999999999');
   await dialog.getByLabel('Đơn vị').fill('W'.repeat(24));
   await dialog.getByLabel('Hạn (không bắt buộc)').fill('2020-01-31');
   // Only the keyboard: the form is submitted with Enter.
   await dialog.getByLabel('Đơn vị').press('Enter');
   await expect(dialog).toBeHidden();
   await expect(card(page, name).getByText('Quá hạn')).toBeVisible();
   await expect(card(page, name).getByText('Hạn 31/01/2020')).toBeVisible();

   const overflow = () =>
      page.evaluate(() =>
         [document.documentElement, ...document.querySelectorAll('main, main *, [role=dialog]')]
            .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
            .map((element) => element.outerHTML.slice(0, 120))
      );
   expect(await overflow()).toEqual([]);
   await card(page, name).getByRole('button', { name: 'Ghi nhận' }).click();
   await expect(page.getByRole('dialog')).toBeVisible();
   expect(await overflow()).toEqual([]);
   await page.keyboard.press('Escape');
   await page.getByRole('button', { name: 'Thông báo' }).click();
   await expect(page.getByRole('switch', { name: 'Gửi tin nhắc' })).toBeVisible();
   // Wait for the slide-in animation before measuring.
   await expect.poll(overflow).toEqual([]);
});

test('closing a dialog returns the keyboard to the control that opened it', async ({ page }) => {
   await signIn(page);
   await page.goto(TARGETS);
   await createTarget(page, 'Focus', '100', 'deals');
   const opened = page.getByRole('dialog');
   for (const control of [
      page.getByRole('button', { name: 'New target' }),
      card(page, 'Focus').getByRole('button', { name: 'Record result' }),
      page.getByRole('button', { name: 'Notifications' }),
   ]) {
      await control.press('Enter');
      await expect(opened).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(opened).toBeHidden();
      await expect(control).toBeFocused();
   }

   const menu = card(page, 'Focus').getByRole('button', { name: 'Actions for Focus' });
   await menu.press('Enter');
   await page.getByRole('menuitem', { name: 'Edit' }).press('Enter');
   await expect(opened).toBeVisible();
   // A menu that is still closing would take the Escape key.
   await expect(page.locator('[role=menu]')).toHaveCount(0);
   await page.keyboard.press('Escape');
   await expect(menu).toBeFocused();
});
