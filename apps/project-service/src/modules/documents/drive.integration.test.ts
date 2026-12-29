import { PayloadValidationPipe } from '@app/common';
import { AwsS3Service } from '@app/core';
import { EntityManager, MikroORM, RequestContext } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { Body, Controller, INestApplication, Inject, Module, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
// oxlint-disable-next-line import/no-unassigned-import -- Nest decorators require reflect metadata.
import 'reflect-metadata';
import request from 'supertest';
import { DocumentsAccess } from './documents-access';
import { useDocumentsBodyLimit } from './documents-body-limit';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { DriveFilesController } from './drive-files.controller';
import { DriveFilesService } from './drive-files.service';
import {
  CreateDocumentDto,
  CreateFolderDto,
  UpdateDocumentDto,
  UpdateFolderDto,
} from './dto/document.dto';
import { CreateDriveUploadDto } from './dto/drive-file.dto';
import { FoldersController } from './folders.controller';
import { FoldersService } from './folders.service';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';
import { TrashController } from './trash.controller';
import { TrashService } from './trash.service';
import { Member, TeamDocument, Workspace, WorkspaceMember } from '../../data-access';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import {
  createIntegrationTestOrm,
  dropIntegrationTestOrm,
} from '../integrations/integration-test-database';
import { WorkspacesService } from '../workspaces/workspaces.service';

const SECRET = 'circle-local-drive-test-secret';
let orm: MikroORM<PostgreSqlDriver>;

// tsx does not emit Nest's design metadata; declare what the pipe and DI need.
Inject(DocumentsService)(DocumentsController, undefined, 0);
Inject(FoldersService)(FoldersController, undefined, 0);
Inject(SearchService)(SearchController, undefined, 0);
Inject(TrashService)(TrashController, undefined, 0);
const paramTypes = (target: object, method: string, types: unknown[]) =>
  Reflect.defineMetadata('design:paramtypes', types, target, method);
paramTypes(DocumentsController.prototype, 'createDocument', [CreateDocumentDto, String]);
paramTypes(DocumentsController.prototype, 'updateDocument', [
  String,
  UpdateDocumentDto,
  String,
]);
paramTypes(FoldersController.prototype, 'create', [CreateFolderDto, String]);
paramTypes(FoldersController.prototype, 'update', [String, UpdateFolderDto, String]);
Inject(DriveFilesService)(DriveFilesController, undefined, 0);
paramTypes(DriveFilesController.prototype, 'createUpload', [
  CreateDriveUploadDto,
  String,
]);

/** In-memory stand-in; real storage is exercised against a running service. */
const stored = new Map<string, number>();
const fakeStorage = {
  isConfigured: () => true,
  getPresignedUploadUrl: async (name: string, _type: string, folder: string) => ({
    uploadUrl: `https://storage.test/${folder}/${name}`,
    fileKey: `${folder}/${name}`,
  }),
  getObjectMetadata: async (key: string) => {
    const size = stored.get(key);
    if (size === undefined) throw new Error('NotFound');
    return { size };
  },
  deleteObject: async (key: string) => void stored.delete(key),
  getPresignedDownloadUrl: async (key: string) => `https://storage.test/${key}`,
  getPresignedPreviewUrl: async (key: string) => `https://storage.test/${key}`,
};

/** Stands for every route outside the drive, which must keep parsing bodies. */
@Controller('other-route')
class OtherRouteController {
  @Post()
  echo(@Body() body: unknown) {
    return body;
  }
}

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: SECRET }),
  ],
  controllers: [
    OtherRouteController,
    FoldersController,
    SearchController,
    TrashController,
    DriveFilesController,
    DocumentsController,
  ],
  providers: [
    { provide: EntityManager, useFactory: () => orm.em },
    {
      provide: WorkspacesService,
      useFactory: (em: EntityManager) => new WorkspacesService(em),
      inject: [EntityManager],
    },
    {
      provide: DocumentsAccess,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new DocumentsAccess(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: DocumentsService,
      useFactory: (em: EntityManager, access: DocumentsAccess) =>
        new DocumentsService(em, access),
      inject: [EntityManager, DocumentsAccess],
    },
    {
      provide: FoldersService,
      useFactory: (access: DocumentsAccess) => new FoldersService(access),
      inject: [DocumentsAccess],
    },
    { provide: AwsS3Service, useValue: fakeStorage },
    {
      provide: DriveFilesService,
      useFactory: (
        em: EntityManager,
        access: DocumentsAccess,
        documents: DocumentsService,
        storage: AwsS3Service,
      ) => new DriveFilesService(em, access, documents, storage),
      inject: [EntityManager, DocumentsAccess, DocumentsService, AwsS3Service],
    },
    {
      provide: SearchService,
      useFactory: (em: EntityManager, access: DocumentsAccess) =>
        new SearchService(em, access),
      inject: [EntityManager, DocumentsAccess],
    },
    {
      provide: TrashService,
      useFactory: (em: EntityManager, access: DocumentsAccess, storage: AwsS3Service) =>
        new TrashService(em, access, storage),
      inject: [EntityManager, DocumentsAccess, AwsS3Service],
    },
    {
      provide: JwtStrategy,
      useFactory: () =>
        new JwtStrategy({
          get: (key: string) => (key === 'JWT_SECRET' ? SECRET : undefined),
        } as ConfigService),
    },
    {
      provide: APP_GUARD,
      useFactory: (reflector: Reflector) => new JwtAuthGuard(reflector),
      inject: [Reflector],
    },
  ],
})
class DriveTestModule {}

describe('Workspace drive API', () => {
  let app: INestApplication;
  const tokens: Record<string, string> = {};

  const as = (member: string) => {
    const agent = request(app.getHttpServer());
    const auth = { Authorization: `Bearer ${tokens[member]}` };
    return {
      get: (path: string) => agent.get(path).set(auth),
      post: (path: string) => agent.post(path).set(auth),
      patch: (path: string) => agent.patch(path).set(auth),
      delete: (path: string) => agent.delete(path).set(auth),
    };
  };

  const createFolder = async (name: string, parentId?: string, workspaceId = 'acme') => {
    const response = await as('owner')
      .post('/documents/folders')
      .send({ workspaceId, name, parentId });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body as { id: string; parentId: string | null; name: string };
  };

  const createPage = async (name: string, folderId?: string, content = '') => {
    const response = await as('owner')
      .post('/documents')
      .send({ workspaceId: 'acme', name, folderId, content });
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body as { id: string; contentVersion: number; name: string };
  };

  before(async () => {
    orm = await createIntegrationTestOrm();
    const em = orm.em.fork();
    for (const id of ['owner', 'guest', 'outsider']) {
      em.persist(new Member({ id, email: `${id}@example.test`, name: id }));
    }
    em.persist([
      new Workspace({
        id: 'ws-acme',
        name: 'Acme',
        slug: 'acme',
        ownerId: 'owner',
        inviteCode: 'acme-invite',
      }),
      new Workspace({
        id: 'ws-other',
        name: 'Other',
        slug: 'other',
        ownerId: 'outsider',
        inviteCode: 'other-invite',
      }),
      new WorkspaceMember({
        id: 'm-owner',
        workspaceId: 'ws-acme',
        memberId: 'owner',
        role: 'Owner',
      }),
      new WorkspaceMember({
        id: 'm-guest',
        workspaceId: 'ws-acme',
        memberId: 'guest',
        role: 'Guest',
      }),
      new WorkspaceMember({
        id: 'm-outsider',
        workspaceId: 'ws-other',
        memberId: 'outsider',
        role: 'Owner',
      }),
    ]);
    await em.flush();

    app = await NestFactory.create(DriveTestModule, { logger: false });
    app.use((_req: unknown, _res: unknown, next: () => void) =>
      RequestContext.create(orm.em, next),
    );
    app.useGlobalPipes(new PayloadValidationPipe());
    useDocumentsBodyLimit(app);
    await app.init();
    const jwt = app.get(JwtService);
    for (const id of ['owner', 'guest', 'outsider']) {
      tokens[id] = jwt.sign({ sub: id, email: `${id}@example.test` });
    }
  });

  after(async () => {
    await app?.close();
    await dropIntegrationTestOrm(orm);
  });

  it('nests folders five deep and reports the path', async () => {
    let parent: string | undefined;
    for (const name of ['one', 'two', 'three', 'four', 'five']) {
      // oxlint-disable-next-line no-await-in-loop -- each folder needs its parent first.
      parent = (await createFolder(name, parent)).id;
    }
    const response = await as('guest').get(
      `/documents/browse?workspaceId=acme&folderId=${parent}`,
    );
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.deepEqual(
      response.body.breadcrumbs.map((crumb: { name: string }) => crumb.name),
      ['one', 'two', 'three', 'four', 'five'],
    );
    assert.equal(response.body.canPurge, false);
    assert.equal(response.body.workspaceId, 'ws-acme');
  });

  it('refuses to move a folder into its own subtree and moves back to the root', async () => {
    const top = await createFolder('top');
    const child = await createFolder('child', top.id);

    const cycle = await as('owner')
      .patch(`/documents/folders/${top.id}`)
      .send({ parentId: child.id });
    assert.equal(cycle.status, 400);

    const root = await as('owner')
      .patch(`/documents/folders/${child.id}`)
      .send({ parentId: null });
    assert.equal(root.status, 200, JSON.stringify(root.body));
    assert.equal(root.body.parentId, null);
  });

  it('never builds a cycle from two concurrent moves', async () => {
    const left = await createFolder('left');
    const right = await createFolder('right');

    const results = await Promise.all([
      as('owner').patch(`/documents/folders/${left.id}`).send({ parentId: right.id }),
      as('owner').patch(`/documents/folders/${right.id}`).send({ parentId: left.id }),
    ]);

    assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
  });

  it('allows duplicate names and stores them NFC', async () => {
    const decomposed = 'Tài liệu'.normalize('NFD');
    const first = await createPage(decomposed);
    const second = await createPage(decomposed);

    assert.notEqual(first.id, second.id);
    assert.equal(first.name, 'Tài liệu'.normalize('NFC'));
  });

  it('rejects a stale content save but lets renames keep the version', async () => {
    const page = await createPage('Spec', undefined, 'v0');
    const path = `/documents/${page.id}`;

    const renamed = await as('owner').patch(path).send({ name: 'Spec 2' });
    assert.equal(renamed.body.contentVersion, 0);

    const first = await as('owner')
      .patch(path)
      .send({ content: 'mine', baseContentVersion: 0 });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.equal(first.body.contentVersion, 1);

    const stale = await as('guest')
      .patch(path)
      .send({ content: 'theirs', baseContentVersion: 0, name: 'lost' });
    assert.equal(stale.status, 409);

    const current = await as('owner').get(path);
    assert.equal(current.body.content, 'mine');
    assert.equal(current.body.name, 'Spec 2');

    const missingVersion = await as('owner').patch(path).send({ content: 'x' });
    assert.equal(missingVersion.status, 400);
    const nullName = await as('owner').patch(path).send({ name: null });
    assert.equal(nullName.status, 422);
  });

  it('hides everything below a trashed folder', async () => {
    const folder = await createFolder('doomed');
    const nested = await createFolder('nested', folder.id);
    const page = await createPage('inside', nested.id);

    const trashed = await as('guest').delete(`/documents/folders/${folder.id}`);
    assert.equal(trashed.status, 200);

    for (const response of [
      await as('owner').get(`/documents/${page.id}`),
      await as('owner').get(`/documents/browse?workspaceId=acme&folderId=${nested.id}`),
      await as('owner')
        .post('/documents')
        .send({ workspaceId: 'acme', name: 'late', folderId: nested.id }),
      await as('owner').patch(`/documents/folders/${nested.id}`).send({ name: 'no' }),
    ]) {
      assert.equal(response.status, 404);
    }

    const list = await as('owner').get('/documents/folders?workspaceId=acme');
    assert.equal(list.status, 200);
    const ids = list.body.map((entry: { id: string }) => entry.id);
    assert.ok(!ids.includes(folder.id) && !ids.includes(nested.id));
  });

  it('answers 404 to outsiders on every route', async () => {
    const folder = await createFolder('private');
    const page = await createPage('secret', folder.id);
    const outsider = as('outsider');

    for (const response of [
      await outsider.get('/documents/browse?workspaceId=acme'),
      await outsider.get('/documents/browse?workspaceId=ws-acme'),
      await outsider.get(`/documents/browse?workspaceId=other&folderId=${folder.id}`),
      await outsider.get('/documents/folders?workspaceId=acme'),
      await outsider.post('/documents/folders').send({ workspaceId: 'acme', name: 'x' }),
      await outsider.patch(`/documents/folders/${folder.id}`).send({ name: 'x' }),
      await outsider.delete(`/documents/folders/${folder.id}`),
      await outsider.post('/documents').send({ workspaceId: 'acme', name: 'x' }),
      await outsider.get(`/documents/${page.id}`),
      await outsider.patch(`/documents/${page.id}`).send({ name: 'x' }),
      await outsider.delete(`/documents/${page.id}`),
    ]) {
      assert.equal(response.status, 404, JSON.stringify(response.body));
    }
  });

  it('cannot move items across workspaces', async () => {
    const foreign = await as('outsider')
      .post('/documents/folders')
      .send({ workspaceId: 'other', name: 'foreign' });
    const folder = await createFolder('local');
    const page = await createPage('local page');

    const movedFolder = await as('owner')
      .patch(`/documents/folders/${folder.id}`)
      .send({ parentId: foreign.body.id });
    const movedPage = await as('owner')
      .patch(`/documents/${page.id}`)
      .send({ folderId: foreign.body.id });

    assert.equal(movedFolder.status, 404);
    assert.equal(movedPage.status, 404);
  });

  it('shows an upload only after completion and keeps it inside the workspace', async () => {
    const presigned = await as('guest').post('/documents/files/presign').send({
      workspaceId: 'acme',
      fileName: 'Đặc tả.pdf',
      contentType: 'application/pdf',
      fileSize: 10,
    });
    assert.equal(presigned.status, 201, JSON.stringify(presigned.body));
    const { id, uploadUrl } = presigned.body;
    const listed = async () => {
      const response = await as('owner').get('/documents/browse?workspaceId=acme');
      return response.body.items.some((item: { id: string }) => item.id === id);
    };

    assert.equal((await as('owner').get(`/documents/${id}`)).status, 404);
    assert.equal(await listed(), false);
    assert.equal((await as('guest').post(`/documents/${id}/complete`)).status, 400);

    stored.set(uploadUrl.replace('https://storage.test/', ''), 10);
    assert.equal((await as('outsider').post(`/documents/${id}/complete`)).status, 404);
    const completed = await as('guest').post(`/documents/${id}/complete`);
    assert.equal(completed.status, 201, JSON.stringify(completed.body));
    assert.equal(completed.body.fileKey, undefined);
    assert.equal(await listed(), true);

    const statuses = await Promise.all(
      ['download', 'preview'].flatMap((action) => [
        as('owner').get(`/documents/${id}/${action}`),
        as('outsider').get(`/documents/${id}/${action}`),
      ]),
    );
    assert.deepEqual(
      statuses.map((response) => response.status),
      [200, 404, 200, 404],
    );
    const tooLarge = await as('owner')
      .post('/documents/files/presign')
      .send({
        workspaceId: 'acme',
        fileName: 'big.bin',
        contentType: 'application/octet-stream',
        fileSize: 26 * 1024 * 1024,
      });
    assert.equal(tooLarge.status, 422);
  });

  const search = async (query: string, member = 'owner') => {
    const response = await as(member).get(
      `/documents/search?workspaceId=acme&q=${encodeURIComponent(query)}`,
    );
    assert.equal(response.status, 200, JSON.stringify(response.body));
    return [...response.body.folders, ...response.body.items].map(
      (entry: { name: string }) => entry.name,
    );
  };

  it('searches names without accents and never returns trashed entries', async () => {
    const folder = await createFolder('Đường ống');
    await createPage('Đặc tả thanh toán', folder.id);

    assert.deepEqual(await search('duong ong'), ['Đường ống']);
    assert.deepEqual(await search('DAC TA THANH'), ['Đặc tả thanh toán']);
    assert.deepEqual(await search('%'), []);
    assert.equal(
      (await as('outsider').get('/documents/search?workspaceId=acme&q=dac')).status,
      404,
    );

    await as('owner').delete(`/documents/folders/${folder.id}`);
    assert.deepEqual(await search('dac ta thanh'), []);
    assert.deepEqual(await search('duong ong'), []);
  });

  it('restores in place, or to the root when the parent is gone', async () => {
    const parent = await createFolder('restore parent');
    const child = await createFolder('restore child', parent.id);
    const early = await createPage('deleted earlier', child.id);
    const kept = await createPage('stays inside', child.id);
    const location = async (id: string) =>
      (await as('owner').get(`/documents/${id}`)).body;

    await as('owner').delete(`/documents/${early.id}`);
    await as('owner').delete(`/documents/folders/${parent.id}`);
    assert.equal(
      (await as('guest').post(`/documents/folders/${parent.id}/restore`)).status,
      201,
    );

    // Restoring the parent does not bring back what was deleted on its own.
    assert.equal((await as('owner').get(`/documents/${early.id}`)).status, 404);
    assert.equal((await location(kept.id)).folderId, child.id);

    await as('owner').delete(`/documents/folders/${child.id}`);
    await as('owner').delete(`/documents/folders/${parent.id}`);
    await as('owner').post(`/documents/folders/${child.id}/restore`);
    assert.deepEqual(
      (await location(kept.id)).breadcrumbs.map((crumb: { name: string }) => crumb.name),
      ['restore child'],
    );

    assert.equal((await as('owner').post(`/documents/${early.id}/restore`)).status, 201);
    assert.equal((await location(early.id)).folderId, child.id);
  });

  it('lets only admins purge, and purges a folder with its files', async () => {
    const folder = await createFolder('purge me');
    const nested = await createFolder('purge nested', folder.id);
    const page = await createPage('purge page', nested.id);
    const presigned = await as('owner').post('/documents/files/presign').send({
      workspaceId: 'acme',
      folderId: nested.id,
      fileName: 'purge.bin',
      contentType: 'application/octet-stream',
      fileSize: 3,
    });
    const key = presigned.body.uploadUrl.replace('https://storage.test/', '');
    stored.set(key, 3);
    await as('owner').post(`/documents/${presigned.body.id}/complete`);
    const path = `/documents/folders/${folder.id}/permanent`;

    assert.equal((await as('owner').delete(path)).status, 404, 'not in the trash yet');
    await as('owner').delete(`/documents/folders/${folder.id}`);

    const listing = await as('guest').get('/documents/trash?workspaceId=acme');
    assert.equal(listing.body.canPurge, false);
    const ids = listing.body.entries.map(
      (row: { entry: { id: string } }) => row.entry.id,
    );
    assert.ok(ids.includes(folder.id) && !ids.includes(nested.id));

    assert.equal((await as('guest').delete(path)).status, 403);
    assert.equal((await as('outsider').delete(path)).status, 404);
    assert.equal((await as('owner').delete(path)).status, 200);

    assert.equal(stored.has(key), false);
    const em = orm.em.fork();
    assert.equal(
      await em.count(TeamDocument, { id: { $in: [page.id, presigned.body.id] } }),
      0,
    );
  });

  it('saves long pages and rejects oversized ones without a server error', async () => {
    const page = await createPage('long page');
    const save = (length: number, baseContentVersion: number) =>
      as('owner')
        .patch(`/documents/${page.id}`)
        .send({ content: 'ạ'.repeat(length), baseContentVersion });

    assert.equal((await save(400_000, 0)).status, 200);
    assert.equal((await save(500_001, 1)).status, 422);
  });

  it('leaves JSON bodies of other routes intact', async () => {
    const response = await as('owner').post('/other-route').send({ status: 'online' });

    assert.deepEqual(response.body, { status: 'online' });
  });

  it('keeps legacy rows without a workspace invisible', async () => {
    const em = orm.em.fork();
    em.persist(new TeamDocument({ id: 'orphan', name: 'orphan', creatorId: 'owner' }));
    await em.flush();

    const response = await as('owner').get('/documents/orphan');
    assert.equal(response.status, 404);
  });
});
