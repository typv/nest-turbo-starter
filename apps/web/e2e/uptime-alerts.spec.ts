import { expect, test, type Page } from '@playwright/test';
import { apiBaseUrl, signIn, webOrigin } from './session';

const PROJECT = '/issue-browser-e2e/project/project-test';
const alertsDialog = (page: Page) =>
   page.getByRole('dialog', { name: 'Alerts when a server goes down' });

/** Not the toast, which is a list item as well. */
const groupRow = (page: Page, name: string) =>
   page.getByRole('listitem').filter({ has: page.getByRole('switch', { name: new RegExp(name) }) });

async function openAlerts(page: Page) {
   await page.goto(`${PROJECT}/uptime`);
   await page.getByRole('button', { name: 'Project alerts' }).click();
   return alertsDialog(page);
}

test.describe.configure({ mode: 'serial' });

test('an admin adds Telegram usernames', async ({ page }) => {
   await page.request.post(`${apiBaseUrl}/circle/api/__e2e/lark/configure`);
   await signIn(page);
   await page.goto('/issue-browser-e2e/settings/integrations');
   const section = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Telegram usernames' }),
   });
   const input = section.getByRole('textbox').first();
   const save = section.getByRole('button', { name: 'Save' });
   await expect(save).toBeDisabled();

   await input.fill('no');
   await save.click();
   await expect(section.getByRole('alert')).toContainText('4 to 32 letters');
   await input.fill('@an_nguyen');
   await save.click();
   await expect(page.getByText('Telegram usernames saved')).toBeVisible();
   await page.reload();
   await expect(input).toHaveValue('@an_nguyen');
});

test('a manager chooses whom the bot tags and where it posts', async ({ page }) => {
   await signIn(page);
   await page.goto(`${PROJECT}/uptime`);
   await expect(page.getByRole('button', { name: 'Project alerts' })).toHaveCount(0);
   await page.getByRole('button', { name: 'Add server' }).click();
   const form = page.getByRole('dialog', { name: 'Add server' });
   await form.getByLabel('Name').fill('API');
   await form.getByLabel('Address').fill('https://8.8.8.8/health');
   await form.getByRole('button', { name: 'Save' }).click();
   await expect(form).toBeHidden();

   await page.goto(`${PROJECT}/settings`);
   await page.getByRole('button', { name: 'Connect Lark group' }).click();
   const picker = page.getByRole('dialog', { name: 'Connect a Lark group' });
   await picker.getByRole('option', { name: 'Lark Support' }).click();
   await expect(picker).toBeHidden();
   await expect(groupRow(page, 'Lark Support')).toContainText('Active');

   const dialog = await openAlerts(page);
   await expect(dialog.getByText(/1 Lark group/)).toBeVisible();
   const people = dialog.getByRole('group', { name: 'People to tag' }).getByRole('checkbox');
   const total = await people.count();
   expect(total).toBeGreaterThan(1);
   for (let index = 0; index < total; index += 1) await expect(people.nth(index)).not.toBeChecked();
   await people.first().click();
   await dialog.getByRole('switch', { name: /Tag everyone/ }).click();
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog).toBeHidden();
   await expect(page.getByText('Alerts saved')).toBeVisible();

   const again = await openAlerts(page);
   await expect(again.getByRole('checkbox', { checked: true })).toHaveCount(1);
   await expect(again.getByRole('switch', { name: /Tag everyone/ })).toBeChecked();
});

test('a server can have its own alerts, and follow the project again', async ({ page }) => {
   await signIn(page);
   // The page of the whole workspace has the same settings, by project.
   await page.goto('/issue-browser-e2e/uptime');
   const project = page.getByRole('region').filter({ hasText: 'API' });
   await expect(project.getByRole('button', { name: /^Alerts of / })).toHaveCount(2);
   const openServer = async () => {
      await page.getByRole('button', { name: 'Alerts of API' }).click();
      return page.getByRole('dialog', { name: 'Alerts when API goes down' });
   };

   let dialog = await openServer();
   const own = () => dialog.getByRole('switch', { name: /own alerts/ });
   await expect(own()).not.toBeChecked();
   await expect(dialog.getByRole('checkbox')).toHaveCount(0);
   await own().click();
   // Starts from what applied so far.
   await expect(dialog.getByRole('checkbox', { checked: true })).toHaveCount(1);
   await dialog.getByRole('checkbox').nth(1).click();
   await dialog.getByRole('switch', { name: /Tag everyone/ }).click();
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog).toBeHidden();
   await expect(page.getByText(/· own alerts/)).toBeVisible();

   const forProject = await openAlerts(page);
   await expect(forProject.getByRole('checkbox', { checked: true })).toHaveCount(1);
   await page.keyboard.press('Escape');
   dialog = await openServer();
   await expect(dialog.getByRole('checkbox', { checked: true })).toHaveCount(2);
   await expect(dialog.getByRole('switch', { name: /Tag everyone/ })).not.toBeChecked();
   await own().click();
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog).toBeHidden();
   await expect(page.getByText(/· own alerts/)).toHaveCount(0);
});

test('members see the choice but cannot change it', async ({ page }) => {
   await signIn(page, 'member-workspace-only');
   const dialog = await openAlerts(page);
   await expect(dialog.getByRole('checkbox')).toHaveCount(1);
   await expect(dialog.getByRole('checkbox')).toBeDisabled();
   await expect(dialog.getByRole('switch')).toBeDisabled();
   await expect(dialog.getByRole('button', { name: 'Save' })).toHaveCount(0);
});

test('fits a phone in Vietnamese, and says when no group is told', async ({ page }) => {
   await page.setViewportSize({ width: 375, height: 800 });
   await signIn(page);
   await page.context().addCookies([{ name: 'locale', value: 'vi', url: webOrigin }]);
   await page.goto(`${PROJECT}/settings`);
   for (const group of ['Lark Support', 'Release room']) {
      await page.getByRole('switch', { name: new RegExp(group) }).click();
      await expect(groupRow(page, group)).toContainText('Tạm dừng');
   }
   await page.goto(`${PROJECT}/uptime`);
   await expect(page.getByText('Chưa có nhóm chat nào nhận tin khi server chết.')).toBeVisible();
   await page.getByRole('button', { name: 'Cảnh báo của dự án' }).click();
   const dialog = page.getByRole('dialog', { name: 'Cảnh báo khi server chết' });
   await expect(dialog).toBeVisible();
   expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
   const box = await dialog.boundingBox();
   expect(box!.x + box!.width).toBeLessThanOrEqual(375);
   // Nobody can be tagged before a group is connected.
   await expect(dialog.getByText('Hãy kết nối nhóm trước')).toBeVisible();
   await expect(dialog.getByRole('checkbox')).toHaveCount(0);
   await expect(dialog.getByRole('button', { name: 'Lưu' })).toHaveCount(0);
   await dialog.getByRole('link', { name: 'Kết nối nhóm' }).click();
   await expect(page).toHaveURL(new RegExp(`${PROJECT}/settings`));
});
