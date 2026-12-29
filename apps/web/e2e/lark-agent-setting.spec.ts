import { expect, test, type Page } from '@playwright/test';
import { webOrigin } from './session';

const settings = {
   configured: true,
   enabled: true,
   appId: 'cli_test',
   domain: 'https://open.larksuite.com',
   groupChatId: 'oc_test',
   appSecretConfigured: true,
   defaultTeamId: 'team-1',
   teams: [{ id: 'team-1', name: 'Core' }],
   members: [],
   pendingDeliveries: 0,
   needsConfiguration: 0,
   failedDeliveries: 0,
};

/** Opens the page against a stubbed API and returns the bodies it saves. */
async function openIntegrations(page: Page, locale: 'en' | 'vi') {
   const user = { id: 'member-1', email: 'owner@example.test', name: 'Owner', role: 'Member' };
   await page.context().addCookies([
      { name: 'accessToken', value: 'test-token', url: webOrigin },
      { name: 'currentUser', value: encodeURIComponent(JSON.stringify(user)), url: webOrigin },
      { name: 'locale', value: locale, url: webOrigin },
   ]);

   const saved: Array<Record<string, unknown>> = [];
   await page.route('**/circle/api/**', (route) =>
      route.fulfill({ status: 404, json: { message: 'Not stubbed' } })
   );
   await page.route('**/circle/api/workspaces', (route) =>
      route.fulfill({ json: [{ id: 'workspace-1', slug: 'acme', name: 'Acme' }] })
   );
   // The first response has no `agentEnabled`, as from a server that does not know it yet.
   await page.route('**/circle/api/workspaces/*/lark-integration', (route) => {
      if (route.request().method() === 'PUT') saved.push(route.request().postDataJSON());
      const agentEnabled = saved.at(-1)?.agentEnabled;
      return route.fulfill({ json: { ...settings, agentEnabled } });
   });
   await page.goto('/acme/settings/integrations');
   return saved;
}

test('turns the Lark AI assistant on only when the settings are saved', async ({ page }) => {
   const saved = await openIntegrations(page, 'en');
   const agent = page.getByRole('switch', { name: 'AI assistant in the Lark group' });

   await expect(agent).not.toBeChecked();
   await expect(page.getByText('are sent to the configured AI provider')).toBeVisible();

   await agent.click();
   expect(saved).toEqual([]);
   await page.getByRole('button', { name: 'Save settings' }).click();

   await expect(page.getByText('Lark workspace settings saved.')).toBeVisible();
   expect(saved).toHaveLength(1);
   expect(saved[0]).toMatchObject({ agentEnabled: true, enabled: true, appId: 'cli_test' });
   await expect(agent).toBeChecked();
});

test('explains the Lark AI assistant in Vietnamese and keeps it off by default', async ({
   page,
}) => {
   const saved = await openIntegrations(page, 'vi');

   await expect(page.getByRole('switch', { name: 'Trợ lý AI trong nhóm Lark' })).not.toBeChecked();
   await expect(page.getByText('sẽ được gửi tới nhà cung cấp AI đã cấu hình')).toBeVisible();

   await page.getByRole('button', { name: 'Lưu cài đặt' }).click();
   await expect(page.getByText('Đã lưu cài đặt Lark của workspace.')).toBeVisible();
   expect(saved[0]).toMatchObject({ agentEnabled: false });
});
