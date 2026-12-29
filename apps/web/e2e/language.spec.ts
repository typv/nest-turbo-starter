import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:3001';
const apiBaseUrl = process.env.CIRCLE_E2E_API_URL || 'http://127.0.0.1:3305';
const heading = (page: Page, name: string) => page.getByRole('heading', { name });

async function chooseLanguage(page: Page, label: string, language: string) {
   await page.getByRole('combobox', { name: label }).click();
   await page.getByRole('option', { name: language }).click();
}

test('switches the interface at once, keeps typed text and remembers the choice', async ({
   page,
}) => {
   const hydrationErrors: string[] = [];
   page.on('console', (message) => {
      if (message.type() === 'error' && /hydrat/i.test(message.text())) {
         hydrationErrors.push(message.text());
      }
   });

   await page.goto('/login');
   await expect(page.locator('html')).toHaveAttribute('lang', 'en');
   await expect(heading(page, 'Log in to your workspace')).toBeVisible();
   await page.getByPlaceholder('name@company.com').fill('someone@example.com');

   await chooseLanguage(page, 'Language', 'Tiếng Việt');
   await expect(heading(page, 'Đăng nhập vào workspace')).toBeVisible();
   await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
   await expect(page.getByPlaceholder('name@company.com')).toHaveValue('someone@example.com');

   await page.reload();
   await expect(heading(page, 'Đăng nhập vào workspace')).toBeVisible();

   await chooseLanguage(page, 'Ngôn ngữ', 'English');
   await expect(heading(page, 'Log in to your workspace')).toBeVisible();
   expect(hydrationErrors).toEqual([]);
});

test('switches the language from the workspace menu', async ({ page, request }) => {
   const session = await (await request.get(`${apiBaseUrl}/circle/api/__e2e/session`)).json();
   await page.context().addCookies([
      { name: 'accessToken', value: encodeURIComponent(session.token), url: origin },
      {
         name: 'currentUser',
         value: encodeURIComponent(JSON.stringify(session.user)),
         url: origin,
      },
   ]);
   await page.goto('/issue-browser-e2e/my-issues');

   await page.getByRole('button', { name: 'Issue Browser E2E' }).click();
   await page.getByRole('menuitem', { name: 'Language' }).click();
   await expect(page.getByRole('menuitemradio', { name: 'English' })).toBeChecked();
   await page.getByRole('menuitemradio', { name: 'Tiếng Việt' }).click();

   await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
   await expect(page.getByRole('link', { name: 'Issue của tôi' })).toBeVisible();
});

test('shows English for an unknown stored language', async ({ page }) => {
   await page.context().addCookies([{ name: 'locale', value: 'xx', url: origin }]);
   await page.goto('/login');
   await expect(page.locator('html')).toHaveAttribute('lang', 'en');
   await expect(heading(page, 'Log in to your workspace')).toBeVisible();
});

test('sends the page in the stored language from the server', async ({ request }) => {
   const response = await request.get('/login', { headers: { Cookie: 'locale=vi' } });
   const html = await response.text();
   expect(html).toContain('<html lang="vi"');
   expect(html).toContain('Đăng nhập vào workspace');
});
