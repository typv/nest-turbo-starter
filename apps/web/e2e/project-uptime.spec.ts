import { expect, test, type Page } from '@playwright/test';
import { apiBaseUrl, signIn, webOrigin } from './session';

const PAGE = '/issue-browser-e2e/project/project-test/uptime';
const WORKSPACE_PAGE = '/issue-browser-e2e/uptime';
const uptime = (page: Page) => page.getByRole('region', { name: 'Uptime' });

/** Lets minutes pass: each one checks every server with this result. */
async function check(page: Page, errorCode: string | null, times = 1, detail?: string) {
   for (let round = 0; round < times; round += 1) {
      const response = await page.request.post(`${apiBaseUrl}/circle/api/__e2e/monitors/check`, {
         data: { errorCode, detail },
      });
      expect(response.ok()).toBeTruthy();
   }
   await page.reload();
}

async function addServer(page: Page, name: string, url: string, project?: string) {
   await page.getByRole('button', { name: 'Add server' }).click();
   const dialog = page.getByRole('dialog', { name: 'Add server' });
   if (project) {
      await dialog.getByRole('combobox', { name: 'Project' }).click();
      await page.getByRole('option', { name: project }).click();
   }
   await dialog.getByLabel('Name').fill(name);
   await dialog.getByLabel('Address').fill(url);
   await dialog.getByRole('button', { name: 'Save' }).click();
   return dialog;
}

test.describe.configure({ mode: 'serial' });

test('a manager follows a server through an outage', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   await expect(page.getByText('No servers are monitored yet')).toBeVisible();

   const dialog = await addServer(page, 'API', 'example.com');
   await expect(dialog.getByRole('alert')).toContainText('starts with http://');
   await dialog.getByLabel('Address').fill('http://127.0.0.1:9180/');
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog.getByRole('alert')).toHaveText('Circle can only monitor public addresses.');
   await dialog.getByLabel('Address').fill('https://8.8.8.8/health?token=secret');
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog).toBeHidden();
   await expect(page.getByRole('button', { name: 'Add server' })).toBeFocused();

   await expect(uptime(page).getByText('Checking')).toBeVisible();
   await expect(uptime(page).getByText('No data yet')).toHaveCount(3);

   await check(page, null);
   await expect(uptime(page).getByText('Up', { exact: true })).toBeVisible();
   await expect(uptime(page).getByText('100%')).toHaveCount(3);

   await check(page, 'http_503', 2);
   await expect(uptime(page).getByText('Up', { exact: true })).toBeVisible();
   await check(page, 'http_503', 1, '{"error":"No database","path":"/health?token=secret"}');
   await expect(uptime(page).getByText('Down', { exact: true })).toBeVisible();
   await expect(uptime(page).getByText(/Down since .+ · HTTP 503/)).toBeVisible();
   await expect(uptime(page).getByText('25%')).toHaveCount(3);

   await check(page, null);
   await expect(uptime(page).getByText('Up', { exact: true })).toBeVisible();
   await expect(uptime(page).getByText(/Down since/)).toHaveCount(0);
   await uptime(page).getByRole('button', { name: 'Recent outages (1)' }).click();
   await expect(uptime(page).getByText(/3 min · HTTP 503/)).toBeVisible();
});

test('the details tell when calls failed and why', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   // Anywhere on the card, here on a percentage.
   await uptime(page).getByText('40%').first().click({ force: true });
   const details = page.getByRole('dialog', { name: 'API', exact: true });
   for (const window of ['24 hours', '7 days', '30 days']) {
      await details.getByRole('tab', { name: window }).click();
      await expect(details.getByText('40%')).toBeVisible();
      await expect(details.getByText('3 failures / 5 calls')).toBeVisible();
      await expect(details.getByRole('img', { name: /periods have failed calls/ })).toBeVisible();
      const failed = details.getByRole('region', { name: 'Failed calls' });
      await expect(failed.getByRole('listitem')).toHaveCount(3);
      await expect(failed.getByText('HTTP 503')).toHaveCount(3);
      await expect(details.getByRole('region', { name: 'Without details' })).toHaveCount(0);
   }
   await expect(details.getByRole('navigation')).toHaveCount(0);
   await details.getByRole('button', { name: /No database/ }).click();
   await expect(details.getByText('The server answered')).toBeVisible();
   await expect(details.getByText('The server sent no text.')).toHaveCount(2);
   await page.keyboard.press('Escape');
   await expect(details).toBeHidden();
   await expect(uptime(page).getByRole('button', { name: 'API', exact: true })).toBeFocused();

   // The other controls of the card keep their own purpose.
   await uptime(page).getByRole('button', { name: 'Alerts of API' }).click();
   await expect(page.getByRole('dialog', { name: 'Alerts when API goes down' })).toBeVisible();
   await expect(details).toBeHidden();
});

test('members see the state but not the full address', async ({ page }) => {
   await signIn(page, 'member-workspace-only');
   await page.goto(PAGE);
   await expect(uptime(page).getByText('Up', { exact: true })).toBeVisible();
   await expect(page.getByText('8.8.8.8').first()).toBeVisible();
   await expect(page.getByText('secret')).toHaveCount(0);
   for (const name of ['Add server', 'Edit API', 'Delete API']) {
      await expect(page.getByRole('button', { name })).toHaveCount(0);
   }
   await expect(page.getByRole('switch', { name: 'Monitor API' })).toHaveCount(0);

   await uptime(page).getByRole('button', { name: 'API', exact: true }).click();
   const details = page.getByRole('dialog', { name: 'API', exact: true });
   await expect(details.getByText('HTTP 503')).toHaveCount(3);
   await expect(details.getByText('No database')).toHaveCount(0);
   await expect(page.getByText('secret')).toHaveCount(0);
});

test('fits a phone in Vietnamese', async ({ page }) => {
   await page.setViewportSize({ width: 375, height: 800 });
   await signIn(page);
   await page.context().addCookies([{ name: 'locale', value: 'vi', url: webOrigin }]);
   await page.goto(PAGE);
   await expect(uptime(page).getByText('Đang chạy')).toBeVisible();
   await expect(uptime(page).getByText('40%')).toHaveCount(3);
   for (const path of [PAGE, WORKSPACE_PAGE]) {
      await page.goto(path);
      const row = page.getByRole('listitem').filter({ hasText: '8.8.8.8' });
      await expect(row).toBeVisible();
      const box = await row.boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(375);
      expect(await row.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
   }
   await page.getByRole('button', { name: 'API', exact: true }).click();
   const details = page.getByRole('dialog', { name: 'API', exact: true });
   await expect(details.getByText('3 lỗi / 5 lần gọi')).toBeVisible();
   await expect(details.getByRole('region', { name: 'Các lần gọi lỗi' })).toBeVisible();
   expect(await details.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
});

test('the workspace page shows the servers of every project', async ({ page }) => {
   await signIn(page);
   await page.goto(WORKSPACE_PAGE);
   const project = page.getByRole('region', { name: 'Browser Test Project' });
   await expect(project.getByRole('heading', { name: 'API' })).toBeVisible();

   const dialog = await addServer(page, 'Worker', 'https://1.1.1.1/', 'Browser Test Project');
   await expect(dialog).toBeHidden();
   await expect(project.getByRole('heading', { name: 'Worker' })).toBeVisible();
   await expect(page.getByText('Monitored servers').locator('..')).toContainText('2');
   await page.getByRole('button', { name: 'Delete Worker' }).click();
   await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
   await expect(project.getByRole('heading', { name: 'Worker' })).toBeHidden();

   await page.getByRole('combobox', { name: 'Filter by project' }).click();
   await page.getByRole('option', { name: 'Browser Test Project' }).click();
   await expect(page).toHaveURL(/project=project-test/);
   await project.getByRole('link', { name: 'Browser Test Project' }).click();
   await expect(page).toHaveURL(new RegExp(PAGE));
   await expect(uptime(page).getByRole('heading', { name: 'API' })).toBeVisible();
});

test('the workspace page opens from the sidebar, but not for guests', async ({ page }) => {
   await signIn(page, 'member-workspace-only');
   await page.goto('/issue-browser-e2e/targets');
   await page.getByRole('link', { name: 'Uptime' }).click();
   await expect(page.getByRole('region', { name: 'Browser Test Project' })).toBeVisible();
   await expect(page.getByRole('button', { name: 'Add server' })).toHaveCount(0);

   await signIn(page, 'member-guest');
   await page.goto(WORKSPACE_PAGE);
   await expect(page.getByText("You don't have access to server uptime")).toBeVisible();
   await expect(page.getByRole('link', { name: 'Uptime' })).toHaveCount(0);
});

test('a manager renames, pauses and deletes a server', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   await page.getByRole('button', { name: 'Edit API' }).click();
   const form = page.getByRole('dialog', { name: 'Edit server' });
   await expect(form.getByLabel('Address')).toHaveValue('https://8.8.8.8/health?token=secret');
   await form.getByLabel('Name').fill('Main API');
   await form.getByRole('button', { name: 'Save' }).click();
   await expect(form).toBeHidden();
   await expect(uptime(page).getByRole('heading', { name: 'Main API' })).toBeVisible();

   await page.getByRole('switch', { name: 'Monitor Main API' }).click();
   await expect(uptime(page).getByText('Paused')).toBeVisible();
   await expect(uptime(page).getByText('40%')).toHaveCount(3);

   await page.getByRole('switch', { name: 'Monitor Main API' }).click();
   await expect(uptime(page).getByText('Checking')).toBeVisible();
   await check(page, 'timeout', 9);
   await uptime(page).getByRole('button', { name: 'Main API', exact: true }).click();
   const failed = page.getByRole('region', { name: 'Failed calls' });
   await expect(failed.getByText('Page 1 of 2')).toBeVisible();
   await expect(failed.getByRole('listitem')).toHaveCount(10);
   await failed.getByRole('button', { name: 'Older calls' }).click();
   await expect(failed.getByText('Page 2 of 2')).toBeVisible();
   await expect(failed.getByRole('listitem')).toHaveCount(2);
   await expect(failed.getByRole('button', { name: 'Older calls' })).toBeDisabled();
   await page.keyboard.press('Escape');

   await page.getByRole('button', { name: 'Delete Main API' }).click();
   await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
   await expect(page.getByText('No servers are monitored yet')).toBeVisible();
});
