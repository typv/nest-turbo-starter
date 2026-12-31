import { expect, test, type Page } from '@playwright/test';
import { apiBaseUrl, signIn } from './session';

const PAGE = '/issue-browser-e2e/recurring-tasks';
const row = (page: Page, name: string) =>
   page.getByRole('listitem').filter({ has: page.getByRole('heading', { name }) });
/** The box of the current period; its name also says which period that is. */
const current = (page: Page, name: string) => row(page, name).getByRole('checkbox').first();
const newTask = (page: Page) => page.getByRole('dialog', { name: 'New task' });

async function choose(page: Page, label: string, option: string) {
   await newTask(page).getByRole('combobox', { name: label }).click();
   await page.getByRole('option', { name: option, exact: true }).click();
}

async function createDaily(page: Page, name: string) {
   await page.getByRole('button', { name: 'New task' }).click();
   await newTask(page).getByLabel('Name').fill(name);
   await choose(page, 'Repeats', 'Every day');
   await newTask(page).getByRole('button', { name: 'Save' }).click();
   await expect(newTask(page)).toBeHidden();
}

test('an owner creates a monthly task, ticks it, corrects it and deletes it', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   await expect(page.getByText('No recurring tasks yet')).toBeVisible();
   await page.getByRole('button', { name: 'New task' }).click();
   const form = newTask(page);
   await expect(form.getByRole('button', { name: 'Save' })).toBeDisabled();
   await form.getByLabel('Name').fill('Pay for the VPS');
   await form.getByLabel('Note').fill('Company card');
   await choose(page, 'Due day', '31');
   await expect(form.getByText('Shorter months use their last day.')).toBeVisible();
   await form.getByRole('button', { name: 'Save' }).click();
   await expect(form).toBeHidden();

   const task = row(page, 'Pay for the VPS');
   await expect(page.getByRole('region', { name: 'Every month' })).toBeVisible();
   await expect(page.getByRole('region', { name: 'Every day' })).toHaveCount(0);
   await expect(task.getByText('Company card')).toBeVisible();
   await expect(task.getByText('Not done').first()).toBeVisible();

   const box = current(page, 'Pay for the VPS');
   await box.focus();
   await page.keyboard.press('Space');
   await expect(box).toBeChecked();
   await expect(task.getByText(/^Done by /)).toBeVisible();
   await expect(box).toBeFocused();
   await page.reload();
   await expect(box).toBeChecked();

   await task.getByRole('button', { name: 'History of Pay for the VPS' }).click();
   const history = page.getByRole('dialog', { name: 'History of “Pay for the VPS”' });
   await history.getByRole('checkbox').first().click();
   await expect(history.getByRole('checkbox').first()).not.toBeChecked();
   await page.keyboard.press('Escape');
   await expect(box).not.toBeChecked();

   await task.getByRole('button', { name: 'Actions for Pay for the VPS' }).click();
   await page.getByRole('menuitem', { name: 'Edit' }).click();
   const edit = page.getByRole('dialog', { name: 'Edit task' });
   await expect(edit.getByRole('combobox', { name: 'Repeats' })).toBeDisabled();
   await edit.getByLabel('Name').fill('Pay for the server');
   await edit.getByRole('button', { name: 'Save' }).click();
   await expect(edit).toBeHidden();

   const renamed = row(page, 'Pay for the server');
   await renamed.getByRole('button', { name: 'Actions for Pay for the server' }).click();
   await page.getByRole('menuitem', { name: 'Delete' }).click();
   const confirm = page.getByRole('alertdialog');
   await expect(confirm.getByText('whole history')).toBeVisible();
   await confirm.getByRole('button', { name: 'Delete' }).click();
   await expect(page.getByText('No recurring tasks yet')).toBeVisible();
});

test('a tick that cannot be saved is taken back', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   await createDaily(page, 'Back up');
   await page.route('**/recurring-tasks/*/periods/*', (route) =>
      route.fulfill({ status: 500, json: { message: 'Out of order' } })
   );
   const box = current(page, 'Back up');
   await box.click();
   await expect(page.getByText('Out of order')).toBeVisible();
   await expect(box).not.toBeChecked();
});

test('members tick tasks but do not manage them, and guests see nothing', async ({ page }) => {
   await signIn(page, 'member-workspace-only');
   await page.goto(PAGE);
   const box = current(page, 'Back up');
   await box.click();
   await expect(box).toBeChecked();
   await expect(row(page, 'Back up').getByRole('button', { name: /^Actions for/ })).toHaveCount(0);
   await expect(
      row(page, 'Back up').getByRole('button', { name: /^Notifications of/ })
   ).toHaveCount(0);
   await expect(page.getByRole('button', { name: 'New task' })).toHaveCount(0);
   await expect(page.getByRole('button', { name: 'Chat groups' })).toHaveCount(0);

   await signIn(page, 'member-guest');
   await page.goto(PAGE);
   await expect(page.getByText("You don't have access to recurring tasks")).toBeVisible();
   await expect(page.getByRole('link', { name: 'Recurring tasks' })).toHaveCount(0);
});

test('an owner reminds a group of one task until the group is removed', async ({
   page,
   request,
}) => {
   await signIn(page);
   await page.goto(PAGE);
   await page.getByRole('button', { name: 'Chat groups' }).click();
   const sheet = page.getByRole('dialog', { name: 'Chat groups' });
   await sheet
      .getByRole('region', { name: 'Telegram', exact: true })
      .getByRole('button', { name: 'Connect group' })
      .click();
   const link = page.getByRole('dialog', { name: 'Connect a Telegram group' });
   const command = await link.getByText(/^\/link [A-Z2-9]{8}$/).textContent();
   await request.post(`${apiBaseUrl}/circle/api/__e2e/telegram/link`, {
      data: {
         code: command!.replace('/link ', ''),
         destinationId: '-1009990077',
         destinationName: 'Bills room',
      },
   });
   await expect(link).toBeHidden();
   await page.keyboard.press('Escape');

   const button = row(page, 'Back up').getByRole('button', { name: /^Notifications of/ });
   await expect(button).toContainText('No notifications');
   await button.click();
   const form = page.getByRole('dialog', { name: 'Notifications of “Back up”' });
   await form.getByRole('checkbox', { name: 'Bills room' }).click();
   // Reminders are the only messages, so choosing a group turns them on.
   const reminders = form.getByRole('switch', { name: 'Remind until done' });
   await expect(reminders).toBeChecked();
   await form.getByRole('button', { name: 'Save' }).click();
   await expect(form).toBeHidden();
   await page.reload();
   await expect(button).toContainText('Bills room · 09:00');

   await button.click();
   await reminders.click();
   await expect(form.getByText('these groups receive nothing')).toBeVisible();
   await form.getByRole('button', { name: 'Save' }).click();
   await expect(button).toContainText('Bills room · reminders off');

   await page.getByRole('button', { name: 'Chat groups' }).click();
   await sheet.getByRole('button', { name: 'Remove Bills room' }).click();
   await page.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
   await expect(sheet.getByText('No Telegram groups connected yet.')).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(button).toContainText('No notifications');
});
