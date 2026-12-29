import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { fetchInbox } from './api/inbox';
import { renderStatusIcon } from './status-utils';

test('notifications can show the icon of their status', async (t) => {
   // JSON cannot carry a component, so the API sends the status without its icon.
   const statuses = [
      { id: 'in-progress', name: 'In Progress', color: '#facc15', category: 'started' },
      { id: 'team-qa', name: 'QA', color: '#22c55e', category: 'completed' },
   ];
   t.mock.method(globalThis, 'fetch', async () =>
      Response.json(statuses.map((status, index) => ({ id: `notification-${index}`, status })))
   );

   const notifications = await fetchInbox();
   assert.equal(notifications.length, 2);
   for (const { status } of notifications) {
      const icon = renderStatusIcon(status.id, status);
      assert.ok(icon);
      assert.match(renderToStaticMarkup(icon), /^<svg/);
   }
});
