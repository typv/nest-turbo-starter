import { expect, test, type Page } from '@playwright/test';
import { signIn } from './session';

const COSTS = '/issue-browser-e2e/costs?from=2026-12&to=2027-03&group=item';

const serverAmounts = (page: Page) =>
   page
      .getByRole('table', { name: 'Monthly costs' })
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name: 'Server' }) })
      .getByRole('cell');

test('a monthly cost counts by day on demand and in full when prepaid', async ({ page }) => {
   await signIn(page);
   await page.goto(COSTS);
   await page.getByRole('button', { name: 'Add cost' }).click();
   const dialog = page.getByRole('dialog', { name: 'Add cost' });
   await dialog.getByLabel('Name').fill('Server');
   await dialog.getByLabel('Amount').fill('186000');
   await dialog.getByLabel('Billing').click();
   await page.getByRole('option', { name: 'On-demand' }).click();
   await dialog.getByLabel('Start date').fill('2026-12-15');
   await dialog.getByLabel('Has an end date').click();
   await dialog.getByLabel('End date', { exact: true }).fill('2026-12-14');
   await expect(dialog.getByText('Cannot be before the start date.')).toBeVisible();
   await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
   await dialog.getByLabel('End date', { exact: true }).fill('2027-03-10');
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog).toBeHidden();
   await expect(serverAmounts(page)).toHaveText([
      '₫102,000',
      '₫186,000',
      '₫186,000',
      '₫60,000',
      '₫534,000',
   ]);

   await page.getByRole('button', { name: 'Actions for Server' }).click();
   await page.getByRole('menuitem', { name: 'Edit' }).click();
   const edit = page.getByRole('dialog', { name: 'Edit cost' });
   await expect(edit.getByLabel('Start date')).toHaveValue('2026-12-15');
   await edit.getByLabel('Billing').click();
   await page.getByRole('option', { name: 'Full month' }).click();
   await expect(edit.getByLabel('First payment date')).toHaveValue('2026-12-15');
   await expect(edit.getByText('Paid on day 15 of every month.')).toBeVisible();
   await edit.getByRole('button', { name: 'Save' }).click();
   await expect(edit).toBeHidden();
   await expect(serverAmounts(page)).toHaveText([
      '₫186,000',
      '₫186,000',
      '₫186,000',
      '—',
      '₫558,000',
   ]);
});
