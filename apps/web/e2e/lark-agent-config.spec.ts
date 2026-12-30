import { expect, test, type Page } from '@playwright/test';
import type { LarkAgentConfig } from '../services/lark-agent-config.service';
import { webOrigin } from './session';

const integration = {
   configured: true,
   enabled: true,
   appId: 'cli_test',
   domain: 'https://open.larksuite.com',
   groupChatId: 'oc_test',
   appSecretConfigured: true,
   agentEnabled: false,
   defaultTeamId: 'team-1',
   teams: [{ id: 'team-1', name: 'Core' }],
   members: [],
   pendingDeliveries: 0,
   needsConfiguration: 0,
   failedDeliveries: 0,
};

const defaults: LarkAgentConfig = {
   instructions: '',
   rules: [],
   topic: { enabled: false, scope: '', refusal: '' },
   toolAccess: {},
   requiredFields: {},
   followUps: [],
};

const write = { access: 'write', choices: ['allow', 'confirm', 'deny'] };
const tools = [
   { key: 'team_get', area: 'team', access: 'read', choices: ['allow', 'deny'], fields: [] },
   { key: 'issue_create', area: 'issue', ...write, fields: ['assigneeId', 'dueDate'] },
   { key: 'issue_update', area: 'issue', ...write, fields: [] },
   {
      key: 'issue_delete',
      area: 'issue',
      access: 'confirm',
      choices: ['confirm', 'deny'],
      fields: [],
   },
   // From a newer server: there is no translation for it.
   { key: 'issue_teleport', area: 'issue', ...write, fields: [] },
];

interface Api {
   saved: LarkAgentConfig[];
   /** Answers the next requests with this status instead. */
   failWith?: number;
}

async function openSettings(page: Page, locale: 'en' | 'vi', api: Partial<Api> = {}) {
   const state: Api = { saved: [], ...api };
   const user = { id: 'member-1', email: 'owner@example.test', name: 'Owner', role: 'Member' };
   await page.context().addCookies([
      { name: 'accessToken', value: 'test-token', url: webOrigin },
      { name: 'currentUser', value: encodeURIComponent(JSON.stringify(user)), url: webOrigin },
      { name: 'locale', value: locale, url: webOrigin },
   ]);
   await page.route('**/circle/api/**', (route) =>
      route.fulfill({ status: 404, json: { message: 'Not stubbed' } })
   );
   await page.route('**/circle/api/workspaces', (route) =>
      route.fulfill({ json: [{ id: 'workspace-1', slug: 'acme', name: 'Acme' }] })
   );
   await page.route('**/circle/api/workspaces/*/lark-integration', (route) =>
      route.fulfill({ json: integration })
   );
   await page.route('**/circle/api/workspaces/*/integrations/telegram/members', (route) =>
      route.fulfill({ json: { members: [] } })
   );
   await page.route('**/circle/api/workspaces/*/lark-agent-config', (route) => {
      if (state.failWith) {
         return route.fulfill({ status: state.failWith, json: { message: 'Refused by the API' } });
      }
      if (route.request().method() === 'PUT') state.saved.push(route.request().postDataJSON());
      return route.fulfill({
         json: {
            config: state.saved.at(-1) ?? defaults,
            tools,
            baseInstructions: 'Cách làm việc:\n- Phần gốc bị khoá',
         },
      });
   });
   await page.goto('/acme/settings/integrations');
   return state;
}

test('saves every part of the assistant configuration and shows it again', async ({ page }) => {
   const api = await openSettings(page, 'en');
   const save = page.getByRole('button', { name: 'Save assistant configuration' });
   await expect(page.getByText('The assistant is off.')).toBeVisible();
   await expect(save).toBeDisabled();

   await page.getByRole('button', { name: /built-in instructions/ }).click();
   await expect(page.getByText('Phần gốc bị khoá')).toBeVisible();
   await page.getByLabel('Your instructions').fill('Keep it short');

   await page.getByRole('button', { name: 'Add rule' }).click();
   await page.getByRole('textbox', { name: 'Rule 1' }).fill('Mention the due date');

   await page.getByRole('switch', { name: 'Refuse unrelated questions' }).click();
   await page.getByLabel('What members can ask about').fill('Our projects');
   await page.getByLabel('Reply to anything else').fill('Only projects, sorry.');

   await page.getByRole('button', { name: 'Issues', exact: true }).click();
   await page.getByRole('combobox', { name: 'Edit an issue' }).click();
   await page.getByRole('option', { name: 'Ask first' }).click();
   await expect(page.getByText('1 change', { exact: true })).toBeVisible();

   await page.getByRole('checkbox', { name: 'Due date' }).click();

   await page.getByRole('button', { name: 'Add step' }).click();
   await page.getByRole('textbox', { name: 'What to do in step 1' }).fill('Ask for an estimate');

   await save.click();
   await expect(page.getByText('Assistant configuration saved.')).toBeVisible();
   expect(api.saved).toHaveLength(1);
   expect(api.saved[0]).toMatchObject({
      instructions: 'Keep it short',
      rules: [{ text: 'Mention the due date', enabled: true }],
      topic: { enabled: true, scope: 'Our projects', refusal: 'Only projects, sorry.' },
      toolAccess: { issue_update: 'confirm' },
      requiredFields: { issue_create: ['dueDate'] },
      followUps: [{ tool: 'issue_create', instruction: 'Ask for an estimate', enabled: true }],
   });

   await page.reload();
   await expect(page.getByLabel('Your instructions')).toHaveValue('Keep it short');
   await expect(page.getByRole('checkbox', { name: 'Due date' })).toBeChecked();
   await expect(page.getByRole('textbox', { name: 'Rule 1' })).toHaveValue('Mention the due date');
});

test('never offers to delete without confirmation', async ({ page }) => {
   await openSettings(page, 'vi');
   await page.getByRole('button', { name: 'Issue', exact: true }).click();
   await expect(page.getByRole('combobox', { name: 'issue_teleport' })).toBeVisible();
   await page.getByRole('combobox', { name: 'Xoá issue' }).click();
   await expect(page.getByRole('option')).toHaveText(['Hỏi xác nhận', 'Tắt']);
});

test('points at what is empty instead of saving it', async ({ page }) => {
   const api = await openSettings(page, 'vi');
   await page.getByRole('switch', { name: 'Từ chối câu hỏi không liên quan' }).click();
   await page.getByRole('button', { name: 'Thêm quy tắc' }).click();
   await page.getByRole('button', { name: 'Lưu cấu hình trợ lý' }).click();

   await expect(page.getByText('Bạn cần ghi rõ những gì được hỏi.')).toBeVisible();
   await expect(page.getByText('Bạn cần ghi câu trả lời.')).toBeVisible();
   await expect(page.getByText('Bạn điền nội dung hoặc xoá mục này.')).toBeVisible();
   expect(api.saved).toEqual([]);

   await page.getByLabel('Những gì được hỏi').fill('Dự án');
   await page.getByLabel('Câu trả lời khi ngoài chủ đề').fill('Mình chỉ hỗ trợ dự án.');
   await page.getByRole('button', { name: 'Xoá quy tắc 1' }).click();
   await page.getByRole('button', { name: 'Lưu cấu hình trợ lý' }).click();
   await expect(page.getByText('Đã lưu cấu hình trợ lý.')).toBeVisible();
   expect(api.saved).toHaveLength(1);
});

test('keeps what was typed when saving fails', async ({ page }) => {
   const api = await openSettings(page, 'en');
   await page.getByLabel('Your instructions').fill('Do not lose this');
   api.failWith = 400;
   await page.getByRole('button', { name: 'Save assistant configuration' }).click();
   await expect(page.getByText('Refused by the API')).toBeVisible();
   await expect(page.getByLabel('Your instructions')).toHaveValue('Do not lose this');

   api.failWith = undefined;
   await page.getByRole('button', { name: 'Save assistant configuration' }).click();
   await expect(page.getByText('Assistant configuration saved.')).toBeVisible();
});

test('leaves the rest of the page usable when the configuration cannot be loaded', async ({
   page,
}) => {
   const api = await openSettings(page, 'en', { failWith: 404 });
   await expect(page.getByText('Could not load the assistant settings.')).toBeVisible({
      timeout: 30_000,
   });
   await expect(page.getByRole('button', { name: 'Save settings' })).toBeEnabled();
   api.failWith = undefined;
   await page.getByRole('button', { name: 'Retry' }).click();
   await expect(page.getByLabel('Your instructions')).toBeVisible();
});

test('works with the keyboard alone', async ({ page }) => {
   const api = await openSettings(page, 'en');
   await page.getByRole('button', { name: 'Issues', exact: true }).focus();
   await page.keyboard.press('Enter');
   await page.keyboard.press('Tab');
   await expect(page.getByRole('combobox', { name: 'Create an issue' })).toBeFocused();
   await page.keyboard.press('Enter');
   await expect(page.getByRole('option', { name: 'Allow' })).toBeFocused();
   await page.keyboard.press('ArrowDown');
   await expect(page.getByRole('option', { name: 'Ask first' })).toBeFocused();
   await page.keyboard.press('Enter');
   await expect(page.getByRole('combobox', { name: 'Create an issue' })).toHaveText('Ask first');

   const dueDate = page.getByRole('checkbox', { name: 'Due date' });
   await dueDate.focus();
   await page.keyboard.press('Space');
   await expect(dueDate).toBeChecked();

   await page.getByRole('button', { name: 'Save assistant configuration' }).focus();
   await page.keyboard.press('Enter');
   await expect(page.getByText('Assistant configuration saved.')).toBeVisible();
   expect(api.saved[0]).toMatchObject({
      toolAccess: { issue_create: 'confirm' },
      requiredFields: { issue_create: ['dueDate'] },
   });
});

test('fits a phone', async ({ page }) => {
   await page.setViewportSize({ width: 375, height: 800 });
   await openSettings(page, 'vi');
   await page.getByRole('button', { name: 'Issue', exact: true }).click();
   await page.getByRole('button', { name: 'Thêm bước' }).click();
   await expect(page.getByRole('textbox', { name: 'Việc cần làm ở bước 1' })).toBeVisible();
   const overflow = await page.evaluate(
      () =>
         [...document.querySelectorAll('form *')].filter(
            (element) => element.getBoundingClientRect().right > window.innerWidth + 1
         ).length
   );
   expect(overflow).toBe(0);
});
