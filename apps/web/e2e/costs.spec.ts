import { expect, test, type Locator, type Page } from '@playwright/test';
import { signIn } from './session';

const COSTS = '/issue-browser-e2e/costs?from=2026-12&to=2027-03&group=item';

const amounts = (page: Page, name: string) =>
   page
      .getByRole('table', { name: 'Monthly costs' })
      .getByRole('row')
      .filter({ has: page.getByRole('rowheader', { name }) })
      .getByRole('cell');

/** Opens the costs page as it looks in the middle of January 2027. */
async function openCosts(page: Page) {
   await page.clock.setFixedTime(new Date('2027-01-15T05:00:00Z'));
   await signIn(page);
   await page.goto(COSTS);
}

async function choosePaymentDate(
   page: Page,
   dialog: Locator,
   month: string,
   year: string,
   day: string
) {
   await dialog.getByRole('button', { name: /^Payment date/ }).click();
   const shown = page.getByRole('group', { name: 'Shown month' });
   await shown.getByRole('combobox').nth(0).click();
   await page.getByRole('option', { name: month }).click();
   await shown.getByRole('combobox').nth(1).click();
   await page.getByRole('option', { name: year }).click();
   await page.getByRole('gridcell', { name: day, exact: true }).click();
   await expect(shown).toBeHidden();
}

async function openBillForm(page: Page, month: string, year: string, name: string, amount: string) {
   await page.getByRole('button', { name: 'Add bill', exact: true }).first().click();
   const dialog = page.getByRole('dialog', { name: 'Add bill' });
   await dialog.getByLabel('Project').click();
   await expect(page.getByPlaceholder('Search projects...')).toBeFocused();
   await page.getByRole('option', { name: /^Shared cost/ }).click();
   await choosePaymentDate(page, dialog, month, year, '15');
   await dialog.getByLabel('Name').fill(name);
   await dialog.getByLabel('Amount').fill(amount);
   return dialog;
}

test('a bill counts in its own month, keeps its files and is copied only on request', async ({
   page,
}) => {
   let uploadStatus = 500;
   await page.route('https://storage.test/**', (route) =>
      route.fulfill({
         status: route.request().method() === 'PUT' ? uploadStatus : 200,
         headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      })
   );
   await openCosts(page);
   const december = page.getByRole('region', { name: 'Dec 2026' });
   const january = page.getByRole('region', { name: 'Jan 2027' });

   const dialog = await openBillForm(page, 'December', '2026', 'Server', '330000');
   const chooser = page.waitForEvent('filechooser');
   await dialog.getByRole('button', { name: 'Attach files' }).click();
   await (
      await chooser
   ).setFiles({
      name: 'invoice.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('0123456789'),
   });
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog.getByText('File upload failed (500)')).toBeVisible();
   // Saving again retries the file without recording the bill twice.
   uploadStatus = 200;
   await dialog.getByRole('button', { name: 'Save' }).click();
   await expect(dialog).toBeHidden();
   await expect(december.getByRole('button', { name: 'Actions for Server' })).toHaveCount(1);
   await expect(december.getByRole('button', { name: 'invoice.pdf' })).toBeVisible();
   await expect(amounts(page, 'Server')).toHaveText(['₫330,000', '—', '—', '—', '₫330,000']);

   // The history shows one month at a time.
   await expect(january).toBeHidden();
   await page.getByRole('button', { name: 'Next year' }).click();
   await expect(december).toBeHidden();
   await expect(january.getByText('Not recorded yet: Server')).toBeVisible();
   await january.getByRole('button', { name: 'Copy from Dec 2026' }).click();
   const copy = page.getByRole('dialog');
   await copy.getByLabel('Amount of Server').fill('350000');
   await copy.getByRole('button', { name: 'Save' }).click();
   await expect(copy).toBeHidden();
   await expect(january.getByText('Not recorded yet')).toBeHidden();
   await expect(january.getByRole('button', { name: 'invoice.pdf' })).toBeHidden();
   await expect(amounts(page, 'Server')).toHaveText(['₫330,000', '₫350,000', '—', '—', '₫680,000']);
   const change = page.getByRole('figure').filter({ hasText: 'Change from the month before' });
   await expect(change.getByText('+20K')).toBeVisible();

   const filter = page.getByRole('combobox', { name: 'Filter by project' });
   await filter.click();
   await page.getByPlaceholder('Search projects...').fill('nothing');
   await expect(page.getByText('No projects found.')).toBeVisible();
   await page.getByPlaceholder('Search projects...').fill('SHÁRED');
   await page.keyboard.press('Enter');
   await expect(filter).toHaveText('Shared costs');

   await page.getByRole('button', { name: 'Previous year' }).click();
   await expect(
      page.getByRole('region', { name: 'Jan 2026' }).getByText('No bills recorded')
   ).toBeVisible();
   await page.getByRole('button', { name: 'Dec 2026: ₫330,000' }).click();
   await december.getByRole('button', { name: 'Actions for Server' }).click();
   await page.getByRole('menuitem', { name: 'Delete' }).click();
   await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
   await expect(amounts(page, 'Server').last()).toHaveText('₫350,000');
   // Only the content panel scrolls; a taller page would leave a blank area under it.
   await page.setViewportSize({ width: 1280, height: 500 });
   expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(500);
});

test('bills follow the workspace rate of each month unless they have their own', async ({
   page,
}) => {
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
   const addBill = async (month: string, year: string, name: string, ownRate?: string) => {
      const dialog = await openBillForm(page, month, year, name, '40');
      await dialog.getByLabel('Currency').click();
      await page.getByRole('option', { name: 'USD' }).click();
      if (ownRate) {
         await dialog.getByLabel('Exchange rate', { exact: true }).click();
         await page.getByRole('option', { name: 'Own rate' }).click();
         await dialog.getByLabel('Exchange rate (VND per USD)').fill(ownRate);
      }
      await dialog.getByRole('button', { name: 'Save' }).click();
      await expect(dialog).toBeHidden();
   };

   await openCosts(page);
   const first = await setRate('December', '2026', '26000');
   await expect(
      first.getByText('Applies to every month until you add another rate.')
   ).toBeVisible();
   await first.getByRole('button', { name: 'Save' }).click();
   await expect(first).toBeHidden();
   await addBill('December', '2026', 'EC2');
   await addBill('February', '2027', 'EC2');
   await addBill('February', '2027', 'Card', '27000');

   const second = await setRate('February', '2027', '26500');
   await expect(second.getByText('Changes Feb 2027 and every month after it.')).toBeVisible();
   await second.getByRole('button', { name: 'Save' }).click();
   await expect(second).toBeHidden();
   await expect(amounts(page, 'EC2')).toHaveText([
      '₫1,040,000',
      '—',
      '₫1,060,000',
      '—',
      '₫2,100,000',
   ]);
   await expect(amounts(page, 'Card').last()).toHaveText('₫1,080,000');

   await page.getByRole('button', { name: 'Exchange rates' }).click();
   await page.getByRole('button', { name: 'Remove rate from Feb 2027' }).click();
   const confirm = page.getByRole('alertdialog');
   await expect(confirm.getByText('Changes Feb 2027 and every month after it.')).toBeVisible();
   await confirm.getByRole('button', { name: 'Delete' }).click();
   await expect(page.getByRole('button', { name: 'Remove rate from Feb 2027' })).toBeHidden();
   await page.keyboard.press('Escape');
   await expect(amounts(page, 'EC2').last()).toHaveText('₫2,080,000');
});

test('a bill moves to the month of its payment date', async ({ page }) => {
   await openCosts(page);
   const january = page.getByRole('region', { name: 'Jan 2027' });

   // A new bill of this month starts from today.
   await page.getByRole('button', { name: 'Add bill', exact: true }).first().click();
   const added = page.getByRole('dialog', { name: 'Add bill' });
   await expect(
      added.getByRole('button', { name: 'Payment date: Jan 15, 2027', exact: true })
   ).toBeVisible();
   await added.getByLabel('Project').click();
   await page.getByRole('option', { name: /^Shared cost/ }).click();
   await added.getByLabel('Name').fill('Domain');
   await added.getByLabel('Amount').fill('90000');
   await added.getByRole('button', { name: 'Save' }).click();
   await expect(added).toBeHidden();
   await expect(january.getByText('Paid Jan 15, 2027')).toBeVisible();

   await january.getByRole('button', { name: 'Actions for Domain' }).click();
   await page.getByRole('menuitem', { name: 'Edit' }).click();
   const edited = page.getByRole('dialog', { name: 'Edit bill' });
   await choosePaymentDate(page, edited, 'December', '2026', '28');
   await edited.getByRole('button', { name: 'Save' }).click();
   await expect(edited).toBeHidden();
   await expect(
      page.getByRole('region', { name: 'Dec 2026' }).getByText('Paid Dec 28, 2026')
   ).toBeVisible();
   await expect(amounts(page, 'Domain')).toHaveText(['₫90,000', '—', '—', '—', '₫90,000']);
});

test('a bill copied without a payment date keeps its month until one is chosen', async ({
   page,
}) => {
   await openCosts(page);
   const january = page.getByRole('region', { name: 'Jan 2027' });
   await january.getByRole('button', { name: 'Copy from Dec 2026' }).click();
   const copy = page.getByRole('dialog');
   await copy.getByRole('button', { name: 'Save' }).click();
   await expect(copy).toBeHidden();
   await expect(january.getByText('Domain', { exact: true })).toBeVisible();
   await expect(january.getByText('Paid Jan')).toBeHidden();

   await january.getByRole('button', { name: 'Actions for Domain' }).click();
   await page.getByRole('menuitem', { name: 'Edit' }).click();
   const edited = page.getByRole('dialog', { name: 'Edit bill' });
   await expect(
      edited.getByText('No payment date yet. This bill counts in Jan 2027.')
   ).toBeVisible();
   await edited.getByLabel('Amount').fill('95000');
   await edited.getByRole('button', { name: 'Save' }).click();
   await expect(edited).toBeHidden();
   await expect(amounts(page, 'Domain')).toHaveText(['₫90,000', '₫95,000', '—', '—', '₫185,000']);
});
