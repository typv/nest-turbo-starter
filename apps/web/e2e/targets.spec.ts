import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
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

async function openGroups(page: Page) {
   await page.getByRole('button', { name: 'Chat groups' }).click();
   return page.getByRole('dialog', { name: 'Chat groups' });
}

const section = (sheet: Locator, name: 'Telegram' | 'Lark') =>
   sheet.getByRole('region', { name, exact: true });
/** Its name also says which groups are told, and when. */
const notifications = (page: Page, name: string) =>
   card(page, name).getByRole('button', { name: `Notifications of “${name}”` });

async function openNotifications(page: Page, name: string) {
   await notifications(page, name).click();
   return page.getByRole('dialog', { name: `Notifications of “${name}”` });
}

async function linkTelegramGroup(
   page: Page,
   request: APIRequestContext,
   sheet: Locator,
   group: { destinationId: string; destinationName: string }
) {
   await section(sheet, 'Telegram').getByRole('button', { name: 'Connect group' }).click();
   const link = page.getByRole('dialog', { name: 'Connect a Telegram group' });
   const command = await link.getByText(/^\/link [A-Z2-9]{8}$/).textContent();
   const linked = await request.post(`${apiBaseUrl}/circle/api/__e2e/telegram/link`, {
      data: { code: command!.replace('/link ', ''), ...group },
   });
   expect(await linked.json()).toMatchObject({ success: true, scopeType: 'workspace' });
   await expect(link).toBeHidden();
   await expect(section(sheet, 'Telegram').getByText(group.destinationName)).toBeVisible();
}

async function chooseTime(page: Page, form: Locator, label: string, hour: string, minute: string) {
   await form.getByRole('combobox', { name: `${label}: hour` }).click();
   await page.getByRole('option', { name: hour, exact: true }).click();
   await form.getByRole('combobox', { name: `${label}: minute` }).click();
   await page.getByRole('option', { name: minute, exact: true }).click();
}

const linkedGroup = {
   id: '11111111-1111-4111-8111-111111111111',
   chatTitle: 'Stubbed group',
   status: 'active',
   eventFilter: [],
   lastErrorCode: null,
   createdAt: '2027-01-01T00:00:00.000Z',
   updatedAt: '2027-01-01T00:00:00.000Z',
};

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

test('an owner links a Telegram group and reminds it of one target', async ({ page, request }) => {
   await signIn(page);
   await page.goto(TARGETS);
   await createTarget(page, 'Sales', '100', 'deals');
   await expect(notifications(page, 'Sales')).toContainText('No notifications');
   const form = await openNotifications(page, 'Sales');
   // Nothing can be set up before a group is connected.
   await expect(form.getByText('No groups are linked yet.')).toBeVisible();
   await expect(form.getByRole('switch', { name: 'Remind every day' })).toHaveCount(0);
   await expect(form.getByRole('button', { name: 'Save' })).toHaveCount(0);
   await form.getByRole('button', { name: 'Connect group' }).click();
   await expect(form).toBeHidden();
   const sheet = page.getByRole('dialog', { name: 'Chat groups' });
   await expect(sheet).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(sheet).toBeHidden();
   await expect(notifications(page, 'Sales')).toBeFocused();

   await openGroups(page);
   await expect(sheet.getByText('No Telegram groups connected yet.')).toBeVisible();
   const timeZone = sheet.getByRole('combobox', { name: 'Time zone' });
   await timeZone.click();
   await page.getByPlaceholder('Search time zones...').fill('tokyo');
   await page.getByRole('option', { name: 'Asia/Tokyo' }).click();
   await expect(page.getByText('Time zone saved')).toBeVisible();
   await expect(timeZone).toHaveText('Asia/Tokyo');

   await linkTelegramGroup(page, request, sheet, {
      destinationId: '-1009990002',
      destinationName: 'Sales room',
   });
   // The events of target groups cannot be chosen.
   await expect(sheet.getByRole('button', { name: 'Show events for Sales room' })).toBeHidden();
   await page.keyboard.press('Escape');
   // Linking a group does not make a target tell it.
   await expect(notifications(page, 'Sales')).toContainText('No notifications');

   await openNotifications(page, 'Sales');
   const save = form.getByRole('button', { name: 'Save' });
   await expect(form.getByText('this target sends nothing')).toBeVisible();
   await expect(form.getByRole('switch', { name: 'Remind every day' })).toHaveCount(0);
   await form.getByRole('checkbox', { name: 'Sales room' }).click();
   await expect(form.getByText('this target sends nothing')).toBeHidden();
   await expect(form.getByText('Time zone: Asia/Tokyo')).toBeVisible();
   await form.getByRole('switch', { name: 'Remind every day' }).click();
   // Nobody can be mentioned on Telegram.
   await expect(form.getByRole('group', { name: 'People to mention' })).toBeHidden();
   await form.getByRole('button', { name: 'Remove 09:00' }).click();
   await expect(save).toBeDisabled();
   const add = form.getByRole('button', { name: 'Add time' });
   await expect(add).toBeDisabled();
   await chooseTime(page, form, 'New time', '17', '30');
   await add.click();
   await chooseTime(page, form, 'New time', '17', '30');
   await expect(form.getByText('17:30 is already in the list.')).toBeVisible();
   await chooseTime(page, form, 'New time', '08', '15');
   await add.click();
   await save.click();
   await expect(form).toBeHidden();

   await page.reload();
   await expect(notifications(page, 'Sales')).toContainText('Sales room · 08:15, 17:30');
   await expect(notifications(page, 'Retries')).toContainText('No notifications');

   await openGroups(page);
   await sheet.getByRole('switch', { name: 'Sales room' }).click();
   await expect(sheet.getByText('Paused')).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(notifications(page, 'Sales')).toContainText('No group can receive messages');

   await openGroups(page);
   await sheet.getByRole('button', { name: 'Remove Sales room' }).click();
   const confirm = page.getByRole('alertdialog');
   await expect(confirm.getByText('is removed from every target')).toBeVisible();
   await confirm.getByRole('button', { name: 'Disconnect' }).click();
   await expect(sheet.getByText('No Telegram groups connected yet.')).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(notifications(page, 'Sales')).toContainText('No notifications');
});

test('an owner reminds a Lark group of a target and mentions a member', async ({
   page,
   request,
}) => {
   const configured = await request.post(`${apiBaseUrl}/circle/api/__e2e/lark/configure`);
   expect(configured.ok()).toBeTruthy();
   await signIn(page);
   await page.goto(TARGETS);
   const sheet = await openGroups(page);
   const lark = section(sheet, 'Lark');
   await expect(lark.getByText('No Lark groups connected yet.')).toBeVisible();

   await lark.getByRole('button', { name: 'Connect group' }).click();
   const picker = page.getByRole('dialog', { name: 'Connect a Lark group' });
   await expect(picker.getByRole('option')).toHaveCount(2);
   const groupName = (await picker.getByRole('option').first().textContent())!.trim();
   await expect(picker.getByPlaceholder('Search groups...')).toBeFocused();
   await picker.getByPlaceholder('Search groups...').fill(groupName);
   await picker.getByRole('option', { name: groupName }).first().click();
   await expect(picker).toBeHidden();
   await expect(page.getByText(`Connected ${groupName}`)).toBeVisible();
   await expect(lark.getByText(groupName)).toBeVisible();

   await lark.getByRole('button', { name: 'Connect group' }).click();
   const linked = picker.getByRole('option').filter({ hasText: 'Linked' });
   await expect(linked).toHaveCount(1);
   await expect(linked).toContainText(groupName);
   await expect(linked).toHaveAttribute('aria-disabled', 'true');
   await page.keyboard.press('Escape');
   await expect(picker).toBeHidden();
   await page.keyboard.press('Escape');
   await expect(sheet).toBeHidden();

   const form = await openNotifications(page, 'Retries');
   const group = form.getByRole('group', { name: 'Lark groups' }).getByRole('checkbox');
   const people = form.getByRole('group', { name: 'People to mention' });
   await group.click();
   await expect(people).toBeHidden();
   await form.getByRole('switch', { name: 'Remind every day' }).click();
   const mapped = people.getByRole('checkbox', { disabled: false });
   await expect(mapped).toHaveCount(1);
   await expect(people.getByRole('checkbox', { disabled: true }).first()).toBeVisible();
   await expect(people.getByText('No Lark open_id yet').first()).toBeVisible();
   await expect(people.getByRole('link', { name: 'Add open_id in Integrations' })).toBeVisible();
   await mapped.click();
   // Hiding the people does not lose the choice.
   await group.click();
   await expect(people).toBeHidden();
   await group.click();
   await expect(mapped).toBeChecked();
   await form.getByRole('button', { name: 'Save' }).click();
   await expect(form).toBeHidden();
   await expect(notifications(page, 'Retries')).toContainText(`${groupName} · 09:00`);
   await expect(notifications(page, 'Retries')).toBeFocused();

   await page.reload();
   await openNotifications(page, 'Retries');
   await expect(group).toBeChecked();
   await expect(mapped).toBeChecked();
   await form.getByRole('switch', { name: 'Remind every day' }).click();
   await form.getByRole('button', { name: 'Save' }).click();
   await expect(form).toBeHidden();
   await expect(notifications(page, 'Retries')).toContainText(groupName);
   await expect(notifications(page, 'Retries')).not.toContainText('09:00');
});

// Continues with the Lark group linked above.
test('each target keeps its own groups', async ({ page, request }) => {
   await signIn(page);
   await page.goto(TARGETS);
   const sheet = await openGroups(page);
   await linkTelegramGroup(page, request, sheet, {
      destinationId: '-1009990003',
      destinationName: 'Support room',
   });
   await page.keyboard.press('Escape');
   for (const channel of ['Lark', 'Telegram']) {
      await createTarget(page, `Only ${channel}`, '10', 'deals');
      const form = await openNotifications(page, `Only ${channel}`);
      await form
         .getByRole('group', { name: `${channel} groups` })
         .getByRole('checkbox')
         .click();
      await form.getByRole('button', { name: 'Save' }).click();
      await expect(form).toBeHidden();
   }

   await page.reload();
   await expect(notifications(page, 'Only Telegram')).toContainText('Support room');
   await expect(notifications(page, 'Only Lark')).not.toContainText(
      /Support room|No notifications/
   );
});

test('a Lark bot that is missing or off cannot be given groups', async ({ page }) => {
   let lark = { configured: false, enabled: false, subscriptions: [] as object[] };
   await page.route('**/integrations/lark', (route) => route.fulfill({ json: lark }));
   await signIn(page);
   await page.goto(TARGETS);
   const sheet = await openGroups(page);
   const larkSection = section(sheet, 'Lark');
   const settings = larkSection.getByRole('link', { name: 'Open Integrations' });
   await expect(larkSection.getByText('This workspace has no Lark bot yet.')).toBeVisible();
   await expect(settings).toHaveAttribute('href', /\/settings\/integrations$/);
   await expect(larkSection.getByRole('button', { name: 'Connect group' })).toBeHidden();

   lark = { configured: true, enabled: false, subscriptions: [linkedGroup] };
   await page.reload();
   await openGroups(page);
   await expect(larkSection.getByText('The Lark bot is off')).toBeVisible();
   await expect(larkSection.getByText('Stubbed group')).toBeVisible();
   await expect(settings).toBeVisible();
   await expect(larkSection.getByRole('button', { name: 'Connect group' })).toBeHidden();
});

test('problems with reading the Lark groups say what to fix', async ({ page }) => {
   let chats: { status: number; json: object } = { status: 200, json: { items: [] } };
   await page.route('**/integrations/lark', (route) =>
      route.fulfill({ json: { configured: true, enabled: true, subscriptions: [] } })
   );
   await page.route('**/integrations/lark/chats', (route) => route.fulfill(chats));
   await signIn(page);
   await page.goto(TARGETS);
   const sheet = await openGroups(page);
   const connect = section(sheet, 'Lark').getByRole('button', { name: 'Connect group' });
   const picker = page.getByRole('dialog', { name: 'Connect a Lark group' });

   await connect.click();
   await expect(picker.getByText('The bot is not in any group yet.')).toBeVisible();
   chats = { status: 200, json: { items: [{ chatId: 'oc_1', name: 'Hà Nội', linked: false }] } };
   await picker.getByRole('button', { name: 'Reload' }).click();
   await picker.getByPlaceholder('Search groups...').fill('ha noi');
   await expect(picker.getByRole('option', { name: 'Hà Nội' })).toBeVisible();
   await page.keyboard.press('Escape');

   chats = { status: 400, json: { message: 'No scope', errorCode: 'lark_missing_scope' } };
   await connect.click();
   await expect(picker.getByText('im:chat:readonly')).toBeVisible();
   chats = { status: 400, json: { message: 'Bad secret', errorCode: 'lark_auth' } };
   await picker.getByRole('button', { name: 'Retry' }).click();
   await expect(picker.getByText('Wrong App ID or App Secret.')).toBeVisible();
   await expect(picker.getByRole('link', { name: 'Open Integrations' })).toBeVisible();
   await page.keyboard.press('Escape');

   chats = { status: 502, json: { message: 'Lark did not answer' } };
   await connect.click();
   await expect(picker.getByText('Lark did not answer')).toBeVisible();
   await expect(picker.getByRole('button', { name: 'Retry' })).toBeVisible();
});

test('notifications are locked while the groups of a channel are unknown', async ({ page }) => {
   const saved: string[] = [];
   page.on('request', (sent) => {
      if (sent.method() === 'PUT') saved.push(sent.url());
   });
   await page.route('**/workspaces/*/integrations/telegram', (route) =>
      route.fulfill({ status: 500, json: { message: 'Telegram groups failed' } })
   );
   await signIn(page);
   await page.goto(TARGETS);
   const form = await openNotifications(page, 'Only Telegram');
   await expect(form.getByRole('alert')).toContainText('The linked groups are not loaded');
   await form.getByRole('switch', { name: 'Remind every day' }).click();
   await expect(form.getByRole('button', { name: 'Save' })).toBeDisabled();
   await form.getByRole('button', { name: 'Remove 09:00' }).press('Tab');
   await page.keyboard.press('Enter');
   await expect(form).toBeVisible();
   expect(saved).toEqual([]);
});

test('notifications that did not load can be loaded again', async ({ page }) => {
   await page.route('**/targets/notifications?*', (route) =>
      route.fulfill({ status: 400, json: { message: 'Failed' } })
   );
   await signIn(page);
   await page.goto(TARGETS);
   const retry = card(page, 'Only Telegram').getByRole('button', {
      name: 'Could not load notifications',
   });
   await expect(retry).toBeVisible();
   await page.unroute('**/targets/notifications?*');
   await retry.click();
   await expect(notifications(page, 'Only Telegram')).toContainText('Support room');
});

test('members only read, guests see nothing', async ({ page }) => {
   await signIn(page, 'member-workspace-only');
   await page.goto(TARGETS);
   await expect(card(page, 'Retries')).toBeVisible();
   await expect(page.getByRole('link', { name: 'Targets' })).toBeVisible();
   await expect(
      page.getByRole('button', { name: /New target|Notifications|notifications|Chat groups/ })
   ).toHaveCount(0);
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
   const lastYear = String(new Date().getFullYear() - 1);
   const dueDate = dialog.getByRole('button', { name: 'Hạn (không bắt buộc)' });
   await dueDate.click();
   await page.getByRole('combobox', { name: 'Tháng đang xem: năm' }).click();
   await page.getByRole('option', { name: lastYear }).click();
   await page.getByRole('combobox', { name: 'Tháng đang xem: tháng' }).click();
   await page.getByRole('option', { name: 'Tháng 1', exact: true }).click();
   await page.getByRole('gridcell', { name: '15', exact: true }).click();
   await expect(dueDate).toHaveText(`15/01/${lastYear}`);
   // Only the keyboard: the form is submitted with Enter.
   await dialog.getByLabel('Đơn vị').press('Enter');
   await expect(dialog).toBeHidden();
   await expect(card(page, name).getByText('Quá hạn')).toBeVisible();
   await expect(card(page, name).getByText(`Hạn 15/01/${lastYear}`)).toBeVisible();

   const overflow = () =>
      page.evaluate(() =>
         [
            document.documentElement,
            ...document.querySelectorAll('main, main *, [role=dialog], [role=dialog] *'),
         ]
            .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
            .map((element) => element.outerHTML.slice(0, 120))
      );
   expect(await overflow()).toEqual([]);
   await card(page, name).getByRole('button', { name: 'Ghi nhận' }).click();
   await expect(page.getByRole('dialog')).toBeVisible();
   expect(await overflow()).toEqual([]);
   await page.keyboard.press('Escape');
   await expect(page.getByRole('dialog')).toBeHidden();
   await card(page, name).getByRole('button', { name: 'Thông báo của' }).click();
   const form = page.getByRole('dialog', { name: 'Thông báo của' });
   for (const group of await form.getByRole('checkbox').all()) await group.click();
   await form.getByRole('switch', { name: 'Nhắc hằng ngày' }).click();
   await expect(form.getByRole('group', { name: 'Người được tag' })).toBeVisible();
   // Wait for the animations before measuring.
   await expect.poll(overflow).toEqual([]);
   await form.getByRole('button', { name: 'Lưu' }).click();
   await expect(form).toBeHidden();
   await expect(card(page, name).getByText('Support room')).toBeVisible();
   await expect.poll(overflow).toEqual([]);
   await page.getByRole('button', { name: 'Nhóm nhận tin' }).click();
   await expect(page.getByRole('dialog', { name: 'Nhóm nhận tin' })).toBeVisible();
   await expect.poll(overflow).toEqual([]);
});

test('closing a dialog returns the keyboard to the control that opened it', async ({
   page,
   request,
}) => {
   await request.post(`${apiBaseUrl}/circle/api/__e2e/lark/configure`);
   await signIn(page);
   await page.goto(TARGETS);
   await createTarget(page, 'Focus', '100', 'deals');
   const opened = page.getByRole('dialog');
   for (const control of [
      page.getByRole('button', { name: 'New target' }),
      card(page, 'Focus').getByRole('button', { name: 'Record result' }),
      notifications(page, 'Focus'),
      page.getByRole('button', { name: 'Chat groups' }),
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

   const sheet = await openGroups(page);
   const connect = section(sheet, 'Lark').getByRole('button', { name: 'Connect group' });
   await connect.press('Enter');
   await expect(page.getByRole('dialog', { name: 'Connect a Lark group' })).toBeVisible();
   // Until the sheet knows it is covered, it would take the Escape key.
   await expect(page.locator('[data-slot=sheet-content]')).toHaveCSS('pointer-events', 'none');
   await page.keyboard.press('Escape');
   await expect(connect).toBeFocused();
});
