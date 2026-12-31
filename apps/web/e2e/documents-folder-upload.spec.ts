import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './session';

const DOCUMENTS = '/issue-browser-e2e/documents';

/** Writes files below a new folder; a path that ends with "/" is an empty folder. */
async function makeFolder(root: string, paths: string[]) {
   await rm(root, { recursive: true, force: true });
   for (const item of paths) {
      const target = path.join(root, item);
      await mkdir(item.endsWith('/') ? target : path.dirname(target), { recursive: true });
      if (!item.endsWith('/')) await writeFile(target, 'content');
   }
   return root;
}

async function openDocuments(page: Page) {
   await page.route('https://storage.test/**', (route) =>
      route.fulfill({
         status: 200,
         headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      })
   );
   await signIn(page);
   await page.goto(DOCUMENTS);
   await expect(page.getByRole('button', { name: 'Upload', exact: true })).toBeVisible();
}

/** Drops real paths from the disk, which page scripts cannot imitate. */
async function dropFromDesktop(page: Page, files: string[]) {
   const zone = await page.getByText('This folder is empty.').boundingBox();
   const client = await page.context().newCDPSession(page);
   for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
      await client.send('Input.dispatchDragEvent', {
         type,
         x: zone!.x + zone!.width / 2,
         y: zone!.y + zone!.height / 2,
         data: { items: [], files, dragOperationsMask: 1 },
      });
   }
}

const uploads = (page: Page) => page.getByRole('region', { name: 'Uploads' });
const fileRow = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('a dropped folder keeps its subfolders, empty ones too', async ({ page }, testInfo) => {
   const many = Array.from({ length: 120 }, (_, index) => `Many/file-${index}.txt`);
   const root = await makeFolder(testInfo.outputPath('Dropped'), [
      'top.txt',
      '.DS_Store',
      'Empty/',
      'Deep/Deeper/leaf.txt',
      ...many,
   ]);
   await openDocuments(page);
   await dropFromDesktop(page, [root]);

   await expect(uploads(page).getByText('Uploads finished')).toBeVisible({ timeout: 40_000 });
   await expect(uploads(page).getByRole('listitem')).toHaveCount(122);
   await expect(uploads(page).getByText('done', { exact: true })).toHaveCount(122);

   await page.getByRole('link', { name: 'Dropped' }).click();
   for (const name of ['Empty', 'Deep', 'Many']) {
      await expect(page.getByRole('link', { name })).toBeVisible();
   }
   await expect(fileRow(page, 'top.txt')).toBeVisible();
   await page.getByRole('link', { name: 'Deep' }).click();
   await page.getByRole('link', { name: 'Deeper' }).click();
   await expect(fileRow(page, 'leaf.txt')).toBeVisible();
});

test('a folder can be chosen from the upload menu', async ({ page }, testInfo) => {
   const root = await makeFolder(testInfo.outputPath('Picked'), ['a.txt', 'Inner/b.txt']);
   await openDocuments(page);
   await page.getByRole('button', { name: 'Upload', exact: true }).click();
   const chooser = page.waitForEvent('filechooser');
   await page.getByRole('menuitem', { name: 'Folder' }).click();
   await (await chooser).setFiles(root);

   await expect(uploads(page).getByText('done', { exact: true })).toHaveCount(2);
   await page.getByRole('link', { name: 'Picked' }).click();
   await page.getByRole('link', { name: 'Inner' }).click();
   await expect(fileRow(page, 'b.txt')).toBeVisible();
});

test('loose files still upload from the menu', async ({ page }) => {
   await openDocuments(page);
   await page.getByRole('button', { name: 'Upload', exact: true }).click();
   const chooser = page.waitForEvent('filechooser');
   await page.getByRole('menuitem', { name: 'Files' }).click();
   await (
      await chooser
   ).setFiles({ name: 'loose.txt', mimeType: 'text/plain', buffer: Buffer.from('content') });
   await expect(uploads(page).getByText('done', { exact: true })).toHaveCount(1);
});

test('a subfolder that is refused does not stop the rest', async ({ page }, testInfo) => {
   const root = await makeFolder(testInfo.outputPath('Partial'), ['Bad/a.txt', 'Good/b.txt']);
   await openDocuments(page);
   await page.route('**/documents/folders', (route) =>
      route.request().postDataJSON()?.name === 'Bad'
         ? route.fulfill({ status: 400, json: { message: 'Refused by the server' } })
         : route.continue()
   );
   await page.getByRole('button', { name: 'Upload', exact: true }).click();
   const chooser = page.waitForEvent('filechooser');
   await page.getByRole('menuitem', { name: 'Folder' }).click();
   await (await chooser).setFiles(root);

   await expect(page.getByText('“Bad” was not uploaded')).toBeVisible();
   await expect(page.getByText('Refused by the server')).toBeVisible();
   await expect(uploads(page).getByRole('listitem')).toHaveCount(1);
   await expect(uploads(page).getByText('done', { exact: true })).toHaveCount(1);
});
