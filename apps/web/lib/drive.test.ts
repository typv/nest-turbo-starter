import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { driveRoutes } from './drive';

describe('driveRoutes', () => {
   it('keeps workspace documents at the workspace level', () => {
      const routes = driveRoutes({ workspaceId: 'acme' });
      assert.equal(routes.root, '/acme/documents');
      assert.equal(routes.folder('a b'), '/acme/documents?folder=a%20b');
      assert.equal(routes.document('d1'), '/acme/documents/d1');
      assert.equal(routes.trash, '/acme/documents/trash');
   });

   it('keeps every page of a project inside that project', () => {
      const routes = driveRoutes({ workspaceId: 'acme', projectId: 'apollo' });
      for (const path of [routes.root, routes.folder('f'), routes.document('d'), routes.trash]) {
         assert.ok(path.startsWith('/acme/project/apollo/documents'), path);
      }
   });

   it('keeps a project opened from the workspace documents there', () => {
      const routes = driveRoutes({ workspaceId: 'acme', projectId: 'a b' }, 'workspace');
      assert.equal(routes.root, '/acme/documents?project=a%20b');
      assert.equal(routes.folder('f1'), '/acme/documents?project=a%20b&folder=f1');
      assert.equal(routes.document('d1'), '/acme/documents/d1');
      assert.equal(routes.trash, '/acme/documents/trash?project=a%20b');
   });
});
