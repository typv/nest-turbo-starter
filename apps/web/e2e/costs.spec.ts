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
   // The list shows the price of a full month, whatever the months above add up to.
   await expect(page.getByText('₫186,000/month')).toBeVisible();
   // Only the content panel scrolls; a taller page would leave a blank area under it.
   await page.setViewportSize({ width: 1280, height: 500 });
   expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(500);
});

test('costs follow the workspace rate of each month unless they have their own', async ({
   page,
}) => {
   const amounts = (name: string) =>
      page
         .getByRole('table', { name: 'Monthly costs' })
         .getByRole('row')
         .filter({ has: page.getByRole('rowheader', { name }) })
         .getByRole('cell');
   const setRate = async (month: string, year: string, rate: string) => {
      await page.getByRole('button', { name: 'Exchange rates' }).click();
      const dialog = page.getByRole('dialog', { name: 'Exchange rates' });
      const [monthSelect, yearSelect] = [0, 1].map((i) => dialog.getByRole('combobox').nth(i));
      await monthSelect.click();
      await page.getByRole('option', { name: month }).click();
      await yearSelect.click();
      await page.getByRole('option', { name: year }).click();
      await dialog.getByLabel('Exchange rate (VND per USD)').fill(rate);
      return dialog;
   };
   const addCost = async (name: string, ownRate?: string) => {
      await page.getByRole('button', { name: 'Add cost' }).click();
      const dialog = page.getByRole('dialog', { name: 'Add cost' });
      await dialog.getByLabel('Name').fill(name);
      await dialog.getByLabel('Amount').fill('40');
      await dialog.getByLabel('Currency').click();
      await page.getByRole('option', { name: 'USD' }).click();
      if (ownRate) {
         await dialog.getByLabel('Exchange rate', { exact: true }).click();
         await page.getByRole('option', { name: 'Own rate' }).click();
         await dialog.getByLabel('Exchange rate (VND per USD)').fill(ownRate);
      }
      await dialog.getByLabel('First payment date').fill('2026-12-15');
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect(dialog).toBeHidden();
   };

   await signIn(page);
   await page.goto(COSTS);
   const first = await setRate('December', '2026', '26000');
   await expect(
      first.getByText('Applies to every month until you add another rate.')
   ).toBeVisible();
   await first.getByRole('button', { name: 'Save' }).click();
   await expect(first).toBeHidden();
   await addCost('EC2');
   await addCost('Card', '27000');

   const second = await setRate('February', '2027', '26500');
   await expect(second.getByText('Changes Feb 2027 and every month after it.')).toBeVisible();
   await second.getByRole('button', { name: 'Save' }).click();
   await expect(second).toBeHidden();
   await expect(amounts('EC2')).toHaveText([
      '₫1,040,000',
      '₫1,040,000',
      '₫1,060,000',
      '₫1,060,000',
      '₫4,200,000',
   ]);
   await expect(amounts('Card').first()).toHaveText('₫1,080,000');
   await expect(amounts('Card').last()).toHaveText('₫4,320,000');

   await page.getByRole('button', { name: 'Exchange rates' }).click();
   await page.getByRole('button', { name: 'Remove rate from Feb 2027' }).click();
   const confirm = page.getByRole('alertdialog');
   await expect(confirm.getByText('Changes Feb 2027 and every month after it.')).toBeVisible();
   await confirm.getByRole('button', { name: 'Delete' }).click();
   await expect(page.getByRole('button', { name: 'Remove rate from Feb 2027' })).toBeHidden();
   await page.keyboard.press('Escape');
   await expect(amounts('EC2').last()).toHaveText('₫4,160,000');
});
