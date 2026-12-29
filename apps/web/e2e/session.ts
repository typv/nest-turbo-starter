import { type Page } from '@playwright/test';

export const apiBaseUrl = process.env.CIRCLE_E2E_API_URL || 'http://127.0.0.1:3305';
export const webOrigin = 'http://127.0.0.1:3001';

/** Signs in as a seeded member; the workspace owner unless told otherwise. */
export async function signIn(page: Page, member = 'member-owner') {
   const response = await page.request.get(
      `${apiBaseUrl}/circle/api/__e2e/session?member=${member}`
   );
   if (!response.ok()) throw new Error(`Could not sign in as ${member}`);
   const session = (await response.json()) as { token: string; user: unknown };
   await page.context().addCookies([
      { name: 'accessToken', value: encodeURIComponent(session.token), url: webOrigin },
      {
         name: 'currentUser',
         value: encodeURIComponent(JSON.stringify(session.user)),
         url: webOrigin,
      },
   ]);
}
