import { expect, test } from '@playwright/test';
import { signIn } from './session';

test('shows notifications with the status of their issue', async ({ page }) => {
   const errors: Error[] = [];
   page.on('pageerror', (error) => errors.push(error));
   await signIn(page);
   await page.goto('/issue-browser-e2e/inbox');

   const row = page.getByRole('heading', { name: 'Browser test issue 1' });
   await expect(row).toBeVisible();
   await row.click();
   await expect(page.getByText('Commented on this issue').first()).toBeVisible();
   expect(errors).toEqual([]);
});
