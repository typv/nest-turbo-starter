import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { apiBaseUrl, signIn, webOrigin } from './session';

const PAGE = '/issue-browser-e2e/project/project-test/architecture';
const DOCUMENTS = `${apiBaseUrl}/circle/api/documents`;
const editor = (page: Page) => page.locator('.ProseMirror');
const diagram = (page: Page) => page.getByRole('img', { name: 'Mermaid diagram' });
const drawing = (page: Page) => page.getByRole('img', { name: 'Excalidraw drawing' });
const canvas = (page: Page) => page.getByRole('dialog', { name: 'Excalidraw drawing' });
const saved = (page: Page) => expect(page.getByRole('status')).toHaveText('Saved');

/** Calls the API like an agent does: with the member's token and no editor. */
async function api(page: Page) {
   const cookies = await page.context().cookies(webOrigin);
   const token = decodeURIComponent(cookies.find(({ name }) => name === 'accessToken')!.value);
   const headers = { Authorization: `Bearer ${token}` };
   const found = await page.request.get(`${DOCUMENTS}/architecture?projectId=project-test`, {
      headers,
   });
   const { documentId } = await found.json();
   const url = `${DOCUMENTS}/${documentId}`;
   return {
      read: async () => (await page.request.get(url, { headers })).json(),
      write: async (content: string, baseContentVersion: number) =>
         page.request.patch(url, { headers, data: { content, baseContentVersion } }),
      drawing: (id: string) => ({
         read: async () => (await page.request.get(`${url}/drawings/${id}`, { headers })).json(),
         write: (scene: unknown, baseVersion: number) =>
            page.request.patch(`${url}/drawings/${id}`, { headers, data: { scene, baseVersion } }),
      }),
   };
}

/** Puts the cursor at the end of a paragraph, as a person would before typing. */
async function clickEndOf(page: Page, text: string) {
   await editor(page).getByText(text, { exact: true }).click();
   // The editor learns about the cursor a moment after the browser.
   await page.waitForTimeout(150);
   await page.keyboard.press('End');
}

/** Picks a block from the "/" menu, on a new line below a paragraph. */
async function insertBelow(page: Page, text: string, query: string) {
   await clickEndOf(page, text);
   await page.keyboard.press('Enter');
   await page.keyboard.type(`/${query}`);
   await page.keyboard.press('Enter');
}

async function drawBox(page: Page, offset = 0) {
   const board = canvas(page).locator('canvas.interactive');
   await expect(board).toBeVisible({ timeout: 30_000 });
   await board.click({ position: { x: 700, y: 120 } });
   await page.keyboard.press('r');
   const box = (await board.boundingBox())!;
   await page.mouse.move(box.x + 420 + offset, box.y + 250);
   await page.mouse.down();
   await page.mouse.move(box.x + 560 + offset, box.y + 340, { steps: 5 });
   await page.mouse.up();
}

const drawingId = (content: string) => /```excalidraw\n(\S+)\n```/.exec(content)?.[1];

test.describe.configure({ mode: 'serial' });

test('a member creates the page from the template', async ({ page }) => {
   const libraries: string[] = [];
   page.on('request', (request) => {
      if (/mermaid|excalidraw/i.test(request.url())) libraries.push(request.url());
   });
   await signIn(page);
   await page.goto(PAGE);
   const create = page.getByRole('button', { name: 'Create architecture page' });
   await expect(create).toBeVisible();
   expect(libraries).toEqual([]);

   await create.click();
   await expect(page.getByLabel('Document title')).toHaveValue('Architecture');
   await expect(diagram(page)).toBeVisible();
   await expect(editor(page).getByRole('columnheader', { name: 'Runs on' })).toBeVisible();
   expect(libraries.some((url) => /excalidraw\/fonts/.test(url))).toBe(false);

   await page.reload();
   await expect(diagram(page)).toBeVisible();
   await expect(create).toHaveCount(0);
});

test('tables keep every cell when someone edits the page', async ({ page }) => {
   await signIn(page);
   const agent = await api(page);
   const table = '| Part | Command |\n| :-- | --- |\n| **API** | `a \\| b` |';
   const { contentVersion } = await agent.read();
   expect((await agent.write(`Intro\n\n${table}\n\nEnd`, contentVersion)).ok()).toBe(true);

   await page.goto(PAGE);
   await expect(editor(page).getByRole('cell', { name: 'a | b' })).toBeVisible();
   await clickEndOf(page, 'End');
   await page.keyboard.type(' of page');
   await expect(async () => {
      expect((await agent.read()).content).toBe(`Intro\n\n${table}\n\nEnd of page`);
   }).toPass();
});

test('a mistake in a Mermaid diagram stays with that diagram', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   await insertBelow(page, 'Intro', 'mermaid');
   await expect(diagram(page)).toBeVisible();

   const block = editor(page).locator('[data-diagram="mermaid"]');
   await expect(block.locator('code')).toBeVisible();
   await page.keyboard.press('End');
   await page.keyboard.type('\nbroken[');
   await expect(block.getByRole('alert')).toContainText('Line 4');
   await expect(diagram(page)).toBeVisible();
   for (let index = 0; index < 'broken['.length; index += 1) {
      await page.keyboard.press('Backspace');
   }
   await expect(block.getByRole('alert')).toHaveCount(0);

   await editor(page).getByText('End of page').click();
   await expect(block.locator('code')).toBeHidden();
   await saved(page);
   await page.reload();
   await expect(diagram(page)).toBeVisible();
});

test('a drawing is made, saved and changed on the page', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   await insertBelow(page, 'End of page', 'excalidraw');
   await drawBox(page);
   await canvas(page).getByRole('button', { name: 'Save', exact: true }).click();
   await expect(canvas(page)).toBeHidden();
   await expect(drawing(page)).toBeVisible();

   const agent = await api(page);
   await expect(async () => {
      expect(drawingId((await agent.read()).content)).toBeTruthy();
   }).toPass();
   const id = drawingId((await agent.read()).content)!;

   await page.reload();
   await expect(drawing(page)).toBeVisible();
   await page.getByRole('button', { name: 'Edit drawing' }).click();
   await drawBox(page, 180);
   await canvas(page).getByRole('button', { name: 'Close', exact: true }).click();
   await page.getByRole('button', { name: 'Keep drawing' }).click();
   await canvas(page).getByRole('button', { name: 'Save', exact: true }).click();
   await expect(canvas(page)).toBeHidden();
   const stored = await agent.drawing(id).read();
   expect(stored.version).toBe(1);
   expect(stored.scene.elements).toHaveLength(2);
});

test('nobody loses a drawing that two people change', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   const agent = await api(page);
   const id = drawingId((await agent.read()).content)!;
   await page.getByRole('button', { name: 'Edit drawing' }).click();
   await drawBox(page, 40);

   const { scene, version } = await agent.drawing(id).read();
   expect((await agent.drawing(id).write(scene, version)).ok()).toBe(true);
   await canvas(page).getByRole('button', { name: 'Save', exact: true }).click();
   await expect(canvas(page).getByText('Someone else changed this drawing')).toBeVisible();
   await canvas(page).getByRole('button', { name: 'Save as a new drawing' }).click();
   await expect(canvas(page)).toBeHidden();
   await expect(drawing(page)).toHaveCount(2);
   await saved(page);
   expect((await agent.drawing(id).read()).version).toBe(version + 1);
});

test('ready-made shapes can be placed in a drawing', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   const agent = await api(page);
   const id = drawingId((await agent.read()).content)!;
   const before = (await agent.drawing(id).read()).scene.elements.length;
   await page.getByRole('button', { name: 'Edit drawing' }).first().click();
   await expect(canvas(page).locator('canvas.interactive')).toBeVisible({ timeout: 30_000 });
   await canvas(page).locator('.sidebar-trigger').click();
   const shapes = canvas(page).locator('.library-unit__active');
   await expect.poll(() => shapes.count(), { timeout: 20_000 }).toBeGreaterThan(300);
   await shapes.first().click();
   await canvas(page).getByRole('button', { name: 'Save', exact: true }).click();
   await expect(canvas(page)).toBeHidden();
   expect((await agent.drawing(id).read()).scene.elements.length).toBeGreaterThan(before);
});

test('an agent changes the text but cannot drop a drawing', async ({ page }) => {
   await signIn(page);
   const agent = await api(page);
   const { content, contentVersion } = await agent.read();
   const refused = await agent.write('# Rewritten', contentVersion);
   expect(refused.status()).toBe(400);
   expect(await refused.text()).toContain(drawingId(content)!);

   const kept = await agent.write(`# Written by an agent\n\n${content}`, contentVersion);
   expect(kept.ok()).toBe(true);
   await page.goto(PAGE);
   await expect(page.getByRole('heading', { name: 'Written by an agent' })).toBeVisible();
   await expect(drawing(page)).toHaveCount(2);

   await page.getByRole('button', { name: 'Remove drawing' }).last().click();
   await expect(drawing(page)).toHaveCount(1);
   await expect(async () => {
      expect((await agent.read()).content.match(/```excalidraw/g)).toHaveLength(1);
   }).toPass();
});

test('nothing inside a drawing runs on the page', async ({ page }) => {
   await signIn(page);
   const agent = await api(page);
   const id = drawingId((await agent.read()).content)!;
   const { scene, version } = await agent.drawing(id).read();
   const elements = scene.elements.map((element: object) => ({
      ...element,
      link: 'javascript:document.title="hacked"',
   }));
   expect((await agent.drawing(id).write({ ...scene, elements }, version)).ok()).toBe(true);
   await page.goto(PAGE);
   await drawing(page).click();
   await page.keyboard.press('Escape');
   await expect(editor(page).locator('svg a, iframe, script')).toHaveCount(0);
   expect(await page.title()).not.toContain('hacked');
});

test('a wide diagram fits the page and can be enlarged', async ({ page }) => {
   await signIn(page);
   const agent = await api(page);
   const { content, contentVersion } = await agent.read();
   const steps = Array.from({ length: 14 }, (_, index) => `s${index}[Step ${index}]`).join(' --> ');
   const wide = `\`\`\`mermaid\nflowchart LR\n   accTitle: Wide\n   ${steps}\n\`\`\``;
   expect((await agent.write(`${wide}\n\n${content}`, contentVersion)).ok()).toBe(true);

   await page.goto(PAGE);
   const picture = page.getByRole('img', { name: 'Wide' });
   await expect(picture).toBeVisible();
   const block = editor(page).locator('[data-diagram="mermaid"]').first();
   const [inPage, frame] = [(await picture.boundingBox())!, (await block.boundingBox())!];
   expect(inPage.x + inPage.width).toBeLessThanOrEqual(frame.x + frame.width);
   const button = (await block.getByRole('button', { name: 'Edit code' }).boundingBox())!;
   expect(button.y + button.height).toBeLessThanOrEqual(inPage.y);

   await picture.click();
   const dialog = page.getByRole('dialog', { name: 'Wide' });
   await expect(dialog.getByRole('img', { name: 'Wide' })).toBeVisible();
   expect((await dialog.getByRole('img', { name: 'Wide' }).boundingBox())!.width).toBeGreaterThan(
      inPage.width
   );
   await page.keyboard.press('Escape');
   await expect(dialog).toBeHidden();
   await expect(block.locator('code')).toBeHidden();

   await block.getByRole('button', { name: 'Enlarge' }).press('Enter');
   await expect(dialog).toBeVisible();
   await page.keyboard.press('Escape');
   expect((await agent.read()).content).toBe(`${wide}\n\n${content}`);
});

/** Picks a menu item and reads the file that the browser saves. */
async function download(page: Page, menu: Locator, item: string) {
   await menu.click();
   const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: item }).click(),
   ]);
   // A click while the menu is still closing would not open it again.
   await expect(page.getByRole('menu')).toHaveCount(0);
   return { name: file.suggestedFilename(), body: await readFile(await file.path()) };
}

test('diagrams are saved as pictures and as files to edit again', async ({ page }) => {
   await signIn(page);
   await page.goto(PAGE);
   const mermaid = editor(page).locator('[data-diagram="mermaid"]').first();
   const excalidraw = editor(page).locator('[data-diagram="excalidraw"]').first();

   for (const [block, extension] of [
      [mermaid, 'mmd'],
      [excalidraw, 'excalidraw'],
   ] as const) {
      const menu = block.getByRole('button', { name: 'Download' });
      const png = await download(page, menu, 'PNG image');
      expect(png.name).toMatch(/\.png$/);
      expect(png.body.subarray(1, 4).toString()).toBe('PNG');
      const svg = (await download(page, menu, 'SVG image')).body.toString();
      expect(svg).toMatch(/^<svg[^>]* width="\d/);
      // Other programs cannot read HTML inside a picture.
      expect(svg).not.toContain('<foreignObject');
      expect((await download(page, menu, `.${extension}`)).name).toMatch(
         new RegExp(`\\.${extension}$`)
      );
   }
});

test('the page is exported with its drawings and without anything that runs', async ({ page }) => {
   await page.addInitScript(() => {
      window.print = () => {
         window.parent.document.body.dataset.printed = document.querySelector('h1')!.innerText;
         window.dispatchEvent(new Event('afterprint'));
      };
   });
   await signIn(page);
   const agent = await api(page);
   const { name, content, contentVersion } = await agent.read();
   const unsafe =
      '<img src=x onerror="alert(1)"><script>alert(1)</script>[bad](javascript:alert(1))';
   expect((await agent.write(`${content}\n\n${unsafe}`, contentVersion)).ok()).toBe(true);
   await page.goto(PAGE);
   await expect(drawing(page).first()).toBeVisible();
   const menu = page.getByRole('button', { name: 'Export' });

   const html = await download(page, menu, 'Web page');
   expect(html.name).toBe(`${name}.html`);
   const text = html.body.toString();
   expect(text).not.toMatch(/<script|onerror|href="javascript|language-excalidraw/);
   expect(text.match(/<img src="data:image\/svg/g)!.length).toBeGreaterThan(1);

   const markdown = await download(page, menu, 'Markdown');
   expect(markdown.name).toBe(`${name}.zip`);
   expect(markdown.body.includes('images/drawing-1.svg')).toBe(true);
   expect(markdown.body.includes('images/drawing-1.excalidraw')).toBe(true);

   await menu.click();
   await page.getByRole('menuitem', { name: 'PDF' }).click();
   await expect(page.locator('body')).toHaveAttribute('data-printed', name);
   await expect(page.locator('iframe')).toHaveCount(0);
});

test('people outside the project see that the page is private', async ({ page }) => {
   await signIn(page, 'member-workspace-only');
   await page.goto(PAGE);
   await expect(page.getByText(/private to/i)).toBeVisible();
   await expect(editor(page)).toHaveCount(0);
});

test('fits a phone in Vietnamese, in the dark', async ({ page }) => {
   await page.setViewportSize({ width: 375, height: 800 });
   await page.emulateMedia({ colorScheme: 'dark' });
   await signIn(page);
   await page.context().addCookies([{ name: 'locale', value: 'vi', url: webOrigin }]);
   await page.goto(PAGE);
   await expect(page.getByRole('img', { name: 'Bản vẽ Excalidraw' })).toBeVisible();
   await expect(page.getByRole('img', { name: 'Sơ đồ Mermaid' }).first()).toBeVisible();
   await expect(page.locator('html')).toHaveClass(/dark/);
   const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
   );
   expect(overflow).toBeLessThanOrEqual(0);
});
