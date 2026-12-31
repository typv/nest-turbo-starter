import { expect, test, type Page } from '@playwright/test';
import { signIn } from './session';

const WORKSPACE = 'issue-browser-e2e';

const project = {
   id: 'project-test',
   name: 'Browser Test Project',
   status: { id: 'planned', name: 'Planned', color: '#777777', category: 'planned' },
   priority: { id: 'no-priority', name: 'No priority' },
   health: { id: 'no-update', name: 'No update', color: '#777777', description: '' },
   percentComplete: 0,
   teamId: 'team-test',
   labels: [],
};

const detail = {
   projectId: project.id,
   summary: '',
   description: [],
   resources: [],
   milestones: [],
   updates: [],
   activity: [],
};

/** Stubs what the forms load and returns the bodies they send to create a view or label. */
async function stubApi(page: Page) {
   const created: Record<string, unknown>[] = [];
   for (const path of ['teams', 'projects', 'views', 'labels']) {
      await page.route(new RegExp(`/circle/api/${path}(\\?.*)?$`), (route) => {
         if (route.request().method() !== 'POST') return route.fulfill({ json: [] });
         const body = route.request().postDataJSON();
         created.push(body);
         return route.fulfill({ status: 201, json: body });
      });
   }
   await page.route(`**/circle/api/projects/${project.id}`, (route) =>
      route.fulfill({ json: project })
   );
   await page.route(`**/circle/api/projects/${project.id}/detail`, (route) =>
      route.fulfill({ json: detail })
   );
   await signIn(page);
   return created;
}

test('a new view belongs to the workspace on screen', async ({ page }) => {
   const created = await stubApi(page);
   await page.goto(`/${WORKSPACE}/views`);

   await page.getByRole('button', { name: 'Create view' }).click();
   const dialog = page.getByRole('dialog');
   await dialog.getByLabel('View name').fill('Blocked');
   await dialog.getByRole('button', { name: 'Create view' }).click();

   await expect.poll(() => created).toHaveLength(1);
   expect(created[0]).toMatchObject({ name: 'Blocked', workspaceId: WORKSPACE });
});

test('a label created from a project belongs to the workspace on screen', async ({ page }) => {
   const created = await stubApi(page);
   await page.goto(`/${WORKSPACE}/project/${project.id}/overview`);

   await page.locator('button[role="combobox"]:has(svg.lucide-tag)').first().click();
   await page.getByPlaceholder('Search labels...').fill('Backend');
   await page.getByRole('option', { name: /Backend/ }).click();

   await expect.poll(() => created).toHaveLength(1);
   expect(created[0]).toMatchObject({ name: 'Backend', workspaceId: WORKSPACE });
});
