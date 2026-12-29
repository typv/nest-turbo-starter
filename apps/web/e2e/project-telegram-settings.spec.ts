import { expect, test } from '@playwright/test';

const apiBaseUrl = process.env.CIRCLE_E2E_API_URL || 'http://127.0.0.1:3305';

test('manages a project Telegram group and creates a link code', async ({ page, request }) => {
   const sessionResponse = await request.get(`${apiBaseUrl}/circle/api/__e2e/session`);
   expect(sessionResponse.ok()).toBeTruthy();
   const session = (await sessionResponse.json()) as { token: string; user: unknown };
   await page.context().addCookies([
      {
         name: 'accessToken',
         value: encodeURIComponent(session.token),
         url: 'http://127.0.0.1:3001',
      },
      {
         name: 'currentUser',
         value: encodeURIComponent(JSON.stringify(session.user)),
         url: 'http://127.0.0.1:3001',
      },
   ]);

   await page.goto('/e2e/project-telegram');
   await expect(page.getByText('Release room')).toBeVisible();
   await expect(page.getByText('Active')).toBeVisible();

   // Pause the group: persisted through PATCH and reflected after refetch.
   const pause = page.waitForResponse(
      (response) => response.request().method() === 'PATCH' && response.ok()
   );
   await page.getByRole('switch', { name: 'Send notifications to Release room' }).click();
   await pause;
   await expect(page.getByText('Paused')).toBeVisible();

   // Narrow the event filter.
   await page.getByRole('button', { name: 'Show events for Release room' }).click();
   const comment = page.getByRole('checkbox', { name: 'New comment' });
   await expect(comment).toBeChecked();
   const filterSaved = page.waitForResponse(
      (response) => response.request().method() === 'PATCH' && response.ok()
   );
   await comment.click();
   await filterSaved;
   await expect(comment).not.toBeChecked();

   // Link a new group: a one-time code and the bot handle are shown.
   await page.getByRole('button', { name: 'Connect group' }).click();
   const dialog = page.getByRole('dialog', { name: 'Connect a Telegram group' });
   await expect(dialog.getByText(/^\/link [A-Z2-9]{8}$/)).toBeVisible();
   await expect(dialog.getByRole('link', { name: '@CircleE2EBot' })).toBeVisible();
   await expect(dialog.getByText(/Code expires in \d+:\d{2}/)).toBeVisible();
   await dialog.getByRole('button', { name: 'Close' }).click();

   // Re-linking the paused group (the recovery path) is detected and closes the dialog.
   await page.getByRole('button', { name: 'Connect group' }).click();
   const command = await dialog.getByText(/^\/link [A-Z2-9]{8}$/).textContent();
   const linked = await request.post(`${apiBaseUrl}/circle/api/__e2e/telegram/link`, {
      data: {
         code: command!.replace('/link ', ''),
         destinationId: '-1009990001',
         destinationName: 'Release room',
      },
   });
   expect(await linked.json()).toEqual({
      success: true,
      scopeName: 'Browser Test Project',
      scopeType: 'project',
   });
   await expect(dialog).toBeHidden({ timeout: 10_000 });
   await expect(page.getByText('Connected Release room')).toBeVisible();
   await expect(page.getByText('Active')).toBeVisible();

   const persisted = await request.get(
      `${apiBaseUrl}/circle/api/projects/project-test/integrations/telegram`,
      { headers: { Authorization: `Bearer ${session.token}` } }
   );
   const body = (await persisted.json()) as {
      subscriptions: Array<{ status: string; eventFilter: string[] }>;
   };
   expect(body.subscriptions).toHaveLength(1);
   expect(body.subscriptions[0].status).toBe('active');
   expect(body.subscriptions[0].eventFilter).not.toContain('issue.commented');
});
