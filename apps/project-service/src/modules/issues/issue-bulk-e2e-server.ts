// oxlint-disable-next-line import/no-unassigned-import -- MikroORM's legacy decorators require reflect metadata.
import { Public } from '@app/common';
import type { AwsS3Service } from '@app/core';
import { EntityManager, MikroORM, RequestContext } from '@mikro-orm/core';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import {
  Body,
  Controller,
  Get,
  Inject,
  Module,
  NotFoundException,
  Post,
  Query,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { randomUUID } from 'node:crypto';
// oxlint-disable-next-line import/no-unassigned-import -- MikroORM's legacy decorators require reflect metadata.
import 'reflect-metadata';
import { IssuesController } from './issues.controller';
import { IssuesService } from './issues.service';
import {
  IntegrationSubscription,
  Issue,
  IssueStatus,
  Member,
  Notification,
  Project,
  Team,
  TeamMember,
  Workspace,
  WorkspaceLarkIntegration,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';
import { ALL_ENTITIES } from '../../data-access/all.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { CostFilesService } from '../costs/cost-files.service';
import { CostsAccess } from '../costs/costs-access';
import { CostsController } from '../costs/costs.controller';
import { CostsService } from '../costs/costs.service';
import { ExchangeRatesController } from '../costs/exchange-rates.controller';
import { ExchangeRatesService } from '../costs/exchange-rates.service';
import { CyclesController } from '../cycles/cycles.controller';
import { CyclesService } from '../cycles/cycles.service';
import { ArchitectureController } from '../documents/architecture.controller';
import { ArchitectureService } from '../documents/architecture.service';
import { DocumentsAccess } from '../documents/documents-access';
import { useDocumentsBodyLimit } from '../documents/documents-body-limit';
import { DocumentsController } from '../documents/documents.controller';
import { DocumentsService } from '../documents/documents.service';
import { DrawingsController } from '../documents/drawings.controller';
import { DrawingsService } from '../documents/drawings.service';
import { DriveFilesController } from '../documents/drive-files.controller';
import { DriveFilesService } from '../documents/drive-files.service';
import { FoldersController } from '../documents/folders.controller';
import { FoldersService } from '../documents/folders.service';
import { SesMailerService } from '../email/ses-mailer.service';
import { InboxController } from '../inbox/inbox.controller';
import { InboxService } from '../inbox/inbox.service';
import { DEFAULT_INTEGRATION_EVENT_FILTER } from '../integrations/integration-event-catalog';
import { IntegrationLinkCodeService } from '../integrations/integration-link-code.service';
import { ProjectTelegramIntegrationController } from '../integrations/project-telegram-integration.controller';
import { ProjectTelegramIntegrationService } from '../integrations/project-telegram-integration.service';
import { WorkspaceTelegramIntegrationController } from '../integrations/workspace-telegram-integration.controller';
import { WorkspaceTelegramIntegrationService } from '../integrations/workspace-telegram-integration.service';
import { WorkspaceTelegramMembersController } from '../integrations/workspace-telegram-members.controller';
import { WorkspaceTelegramMembersService } from '../integrations/workspace-telegram-members.service';
import { IssueStatusesController } from '../issue-statuses/issue-statuses.controller';
import { IssueStatusesService } from '../issue-statuses/issue-statuses.service';
import { LarkApiClient } from '../lark-integration/lark-api.client';
import { LarkIntegrationController } from '../lark-integration/lark-integration.controller';
import { LarkIntegrationService } from '../lark-integration/lark-integration.service';
import { ProjectLarkGroupsController } from '../lark-integration/project-lark-groups.controller';
import { ProjectLarkGroupsService } from '../lark-integration/project-lark-groups.service';
import { WorkspaceLarkGroupsController } from '../lark-integration/workspace-lark-groups.controller';
import { WorkspaceLarkGroupsService } from '../lark-integration/workspace-lark-groups.service';
import { MembersController } from '../members/members.controller';
import { MembersService } from '../members/members.service';
import { MonitorAlertsService } from '../monitors/monitor-alerts.service';
import { MonitorChecksService } from '../monitors/monitor-checks.service';
import { MonitorHistoryService } from '../monitors/monitor-history.service';
import {
  MonitorsController,
  WorkspaceMonitorsController,
} from '../monitors/monitors.controller';
import { MonitorsService } from '../monitors/monitors.service';
import { PresenceService } from '../presence/presence.service';
import { RecurringCompletionsService } from '../recurring-tasks/recurring-completions.service';
import { RecurringNotificationsService } from '../recurring-tasks/recurring-notifications.service';
import { RecurringTasksAccess } from '../recurring-tasks/recurring-tasks-access';
import { RecurringTasksController } from '../recurring-tasks/recurring-tasks.controller';
import { RecurringTasksService } from '../recurring-tasks/recurring-tasks.service';
import { TargetEntriesService } from '../targets/target-entries.service';
import { TargetNotificationsController } from '../targets/target-notifications.controller';
import { TargetNotificationsService } from '../targets/target-notifications.service';
import { TargetsAccess } from '../targets/targets-access';
import { TargetsController } from '../targets/targets.controller';
import { TargetsService } from '../targets/targets.service';
import { WorkspacesController } from '../workspaces/workspaces.controller';
import { WorkspacesService } from '../workspaces/workspaces.service';

const TEST_JWT_SECRET = 'circle-local-issue-browser-test-secret';
const TEST_USER = {
  id: 'member-owner',
  email: 'owner@example.test',
  name: 'Workspace Owner',
  role: 'Member' as const,
};
const OTHER_USERS = [
  {
    id: 'member-workspace-only',
    email: 'workspace-only@example.test',
    name: 'Workspace Only',
    role: 'Member' as const,
  },
  {
    id: 'member-guest',
    email: 'guest@example.test',
    name: 'Workspace Guest',
    role: 'Guest' as const,
  },
];
const DEFAULT_PORT = 3305;

/** Accepts every upload; the browser test answers requests to this address. */
const E2E_STORAGE = {
  isConfigured: () => true,
  getPresignedUploadUrl: async (name: string, _type: string, folder: string) => ({
    uploadUrl: `https://storage.test/${folder}/${name}`,
    fileKey: `${folder}/${name}`,
  }),
  getObjectMetadata: async () => ({ size: 10 }),
  deleteObject: async () => undefined,
  getPresignedDownloadUrl: async (key: string) => `https://storage.test/${key}`,
  getPresignedPreviewUrl: async (key: string) => `https://storage.test/${key}`,
};

const E2E_LARK_CHATS = [
  { chatId: 'oc_e2e_sales', name: 'Lark Sales' },
  { chatId: 'oc_e2e_support', name: 'Lark Support' },
];
const E2E_LARK_MEMBER = { memberId: 'member-workspace-only', openId: 'ou_e2e_member' };

let testOrm: MikroORM<PostgreSqlDriver> | undefined;

@Controller('__e2e')
class IssueBulkE2ESessionController {
  constructor(private readonly jwtService: JwtService) {}

  @Public()
  @Get('health')
  health() {
    return { ready: true };
  }

  @Public()
  @Get('session')
  async session(@Query('member') memberId = TEST_USER.id) {
    const user = [TEST_USER, ...OTHER_USERS].find(({ id }) => id === memberId);
    if (!user) throw new NotFoundException(`Unknown test member ${memberId}`);
    const { id, email, name, role } = user;
    const token = await this.jwtService.signAsync({ sub: id, email, name, role });
    return { token, user };
  }
}

/** Plays the Telegram bot: consumes a link code as if `/link CODE` was sent in a group. */
@Controller('__e2e/telegram')
class TelegramBotE2EController {
  constructor(private readonly linkCodes: IntegrationLinkCodeService) {}

  @Public()
  @Post('link')
  link(@Body() body: { code: string; destinationId: string; destinationName?: string }) {
    return this.linkCodes.consume({ channel: 'telegram', ...body });
  }
}

/** Sets up Lark on demand, so the other browser tests see a workspace without it. */
@Controller('__e2e/lark')
class LarkE2EController {
  constructor(private readonly em: EntityManager) {}

  @Public()
  @Post('configure')
  async configure() {
    const workspaceId = 'workspace-test';
    await this.em.upsert(WorkspaceLarkIntegration, {
      id: 'lark-test',
      workspaceId,
      appId: 'cli_e2e',
      appSecretCiphertext: 'never-decrypted',
      domain: 'https://open.larksuite.com',
      groupChatId: 'oc_e2e_assignments',
      enabled: true,
      agentEnabled: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await this.em.upsert(WorkspaceLarkMember, {
      id: 'lark-member-test',
      workspaceId,
      ...E2E_LARK_MEMBER,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return { chats: E2E_LARK_CHATS, member: E2E_LARK_MEMBER };
  }
}

/** Plays the passing of a minute: checks every server, all with the given result. */
@Controller('__e2e/monitors')
class MonitorE2EController {
  private rounds = 0;
  private readonly firstRoundAt = Date.now() - 60 * 60_000;

  constructor(private readonly checks: MonitorChecksService) {}

  @Public()
  @Post('check')
  async check(@Body() body: { errorCode: string | null; detail?: string }) {
    this.rounds += 1;
    await this.checks.run(new Date(this.firstRoundAt + this.rounds * 60_000), {
      probe: async () =>
        body.errorCode === null
          ? null
          : { errorCode: body.errorCode, durationMs: 212, detail: body.detail ?? null },
      isOnline: async () => true,
    });
    return { rounds: this.rounds };
  }
}

// tsx does not emit Nest's constructor type metadata; bind controller tokens explicitly.
Inject(IntegrationLinkCodeService)(TelegramBotE2EController, undefined, 0);
Inject(EntityManager)(LarkE2EController, undefined, 0);
Inject(LarkIntegrationService)(LarkIntegrationController, undefined, 0);
Inject(WorkspaceLarkGroupsService)(WorkspaceLarkGroupsController, undefined, 0);
Inject(JwtService)(IssueBulkE2ESessionController, undefined, 0);
Inject(IssuesService)(IssuesController, undefined, 0);
Inject(IssueStatusesService)(IssueStatusesController, undefined, 0);
Inject(CyclesService)(CyclesController, undefined, 0);
Inject(WorkspacesService)(WorkspacesController, undefined, 0);
Inject(MembersService)(MembersController, undefined, 0);
Inject(ProjectTelegramIntegrationService)(
  ProjectTelegramIntegrationController,
  undefined,
  0,
);
Inject(WorkspaceTelegramIntegrationService)(
  WorkspaceTelegramIntegrationController,
  undefined,
  0,
);
Inject(CostsService)(CostsController, undefined, 0);
Inject(CostFilesService)(CostsController, undefined, 1);
Inject(ExchangeRatesService)(ExchangeRatesController, undefined, 0);
Inject(TargetsService)(TargetsController, undefined, 0);
Inject(TargetEntriesService)(TargetsController, undefined, 1);
Inject(TargetNotificationsService)(TargetNotificationsController, undefined, 0);
Inject(RecurringTasksService)(RecurringTasksController, undefined, 0);
Inject(RecurringCompletionsService)(RecurringTasksController, undefined, 1);
Inject(RecurringNotificationsService)(RecurringTasksController, undefined, 2);
Inject(InboxService)(InboxController, undefined, 0);
Inject(MonitorsService)(MonitorsController, undefined, 0);
Inject(MonitorAlertsService)(MonitorsController, undefined, 1);
Inject(MonitorHistoryService)(MonitorsController, undefined, 2);
Inject(ProjectLarkGroupsService)(ProjectLarkGroupsController, undefined, 0);
Inject(WorkspaceTelegramMembersService)(WorkspaceTelegramMembersController, undefined, 0);
Inject(MonitorsService)(WorkspaceMonitorsController, undefined, 0);
Inject(MonitorChecksService)(MonitorE2EController, undefined, 0);
Inject(FoldersService)(FoldersController, undefined, 0);
Inject(DriveFilesService)(DriveFilesController, undefined, 0);
Inject(ArchitectureService)(ArchitectureController, undefined, 0);
Inject(DrawingsService)(DrawingsController, undefined, 0);
Inject(DocumentsService)(DocumentsController, undefined, 0);

const TELEGRAM_CONFIG = {
  get: (key: string) => (key === 'app.telegramBotUsername' ? 'CircleE2EBot' : undefined),
} as ConfigService;

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({ secret: TEST_JWT_SECRET }),
  ],
  controllers: [
    IssueBulkE2ESessionController,
    IssuesController,
    IssueStatusesController,
    CyclesController,
    WorkspacesController,
    MembersController,
    ProjectTelegramIntegrationController,
    TelegramBotE2EController,
    WorkspaceTelegramIntegrationController,
    WorkspaceTelegramMembersController,
    LarkE2EController,
    LarkIntegrationController,
    WorkspaceLarkGroupsController,
    ProjectLarkGroupsController,
    CostsController,
    ExchangeRatesController,
    TargetNotificationsController,
    TargetsController,
    RecurringTasksController,
    InboxController,
    MonitorsController,
    WorkspaceMonitorsController,
    MonitorE2EController,
    FoldersController,
    DriveFilesController,
    ArchitectureController,
    DrawingsController,
    DocumentsController,
  ],
  providers: [
    {
      provide: EntityManager,
      useFactory: () => {
        if (!testOrm) throw new Error('E2E database is not initialized');
        return testOrm.em;
      },
    },
    {
      provide: WorkspacesService,
      useFactory: (em: EntityManager) => new WorkspacesService(em),
      inject: [EntityManager],
    },
    {
      provide: SesMailerService,
      useValue: {},
    },
    {
      provide: PresenceService,
      useValue: { getUsersPresence: async () => ({}) },
    },
    {
      provide: MembersService,
      useFactory: (
        em: EntityManager,
        mailer: SesMailerService,
        workspaces: WorkspacesService,
        presence: PresenceService,
      ) => new MembersService(em, mailer, workspaces, presence),
      inject: [EntityManager, SesMailerService, WorkspacesService, PresenceService],
    },
    {
      provide: IssuesService,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new IssuesService(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: IssueStatusesService,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new IssueStatusesService(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: CyclesService,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new CyclesService(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: IntegrationLinkCodeService,
      useFactory: (em: EntityManager) => new IntegrationLinkCodeService(em),
      inject: [EntityManager],
    },
    {
      provide: ProjectTelegramIntegrationService,
      useFactory: (
        em: EntityManager,
        workspaces: WorkspacesService,
        linkCodes: IntegrationLinkCodeService,
      ) =>
        new ProjectTelegramIntegrationService(em, workspaces, linkCodes, TELEGRAM_CONFIG),
      inject: [EntityManager, WorkspacesService, IntegrationLinkCodeService],
    },
    {
      provide: WorkspaceTelegramIntegrationService,
      useFactory: (
        em: EntityManager,
        workspaces: WorkspacesService,
        linkCodes: IntegrationLinkCodeService,
      ) =>
        new WorkspaceTelegramIntegrationService(
          em,
          workspaces,
          linkCodes,
          TELEGRAM_CONFIG,
        ),
      inject: [EntityManager, WorkspacesService, IntegrationLinkCodeService],
    },
    { provide: LarkApiClient, useValue: { listBotChats: async () => E2E_LARK_CHATS } },
    {
      provide: LarkIntegrationService,
      useFactory: (em: EntityManager, lark: LarkApiClient) =>
        new LarkIntegrationService(em, lark),
      inject: [EntityManager, LarkApiClient],
    },
    {
      provide: WorkspaceLarkGroupsService,
      useFactory: (
        em: EntityManager,
        workspaces: WorkspacesService,
        lark: LarkApiClient,
      ) => new WorkspaceLarkGroupsService(em, workspaces, lark),
      inject: [EntityManager, WorkspacesService, LarkApiClient],
    },
    ...[MonitorAlertsService, MonitorHistoryService, WorkspaceTelegramMembersService].map(
      (Service) => ({
        provide: Service,
        useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
          new Service(em, workspaces),
        inject: [EntityManager, WorkspacesService],
      }),
    ),
    {
      provide: ProjectLarkGroupsService,
      useFactory: (
        em: EntityManager,
        workspaces: WorkspacesService,
        lark: LarkApiClient,
      ) => new ProjectLarkGroupsService(em, workspaces, lark),
      inject: [EntityManager, WorkspacesService, LarkApiClient],
    },
    {
      provide: CostsAccess,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new CostsAccess(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: CostFilesService,
      useFactory: (em: EntityManager, access: CostsAccess) =>
        new CostFilesService(em, access, E2E_STORAGE as unknown as AwsS3Service),
      inject: [EntityManager, CostsAccess],
    },
    {
      provide: CostsService,
      useFactory: (em: EntityManager, access: CostsAccess, files: CostFilesService) =>
        new CostsService(em, access, files),
      inject: [EntityManager, CostsAccess, CostFilesService],
    },
    {
      provide: ExchangeRatesService,
      useFactory: (em: EntityManager, access: CostsAccess) =>
        new ExchangeRatesService(em, access),
      inject: [EntityManager, CostsAccess],
    },
    {
      provide: TargetsAccess,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new TargetsAccess(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    ...[TargetsService, TargetEntriesService, TargetNotificationsService].map(
      (Service) => ({
        provide: Service,
        useFactory: (em: EntityManager, access: TargetsAccess) => new Service(em, access),
        inject: [EntityManager, TargetsAccess],
      }),
    ),
    {
      provide: RecurringTasksAccess,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new RecurringTasksAccess(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    ...[RecurringTasksService, RecurringCompletionsService].map((Service) => ({
      provide: Service,
      useFactory: (em: EntityManager, access: RecurringTasksAccess) =>
        new Service(em, access),
      inject: [EntityManager, RecurringTasksAccess],
    })),
    {
      provide: RecurringNotificationsService,
      useFactory: (access: RecurringTasksAccess) =>
        new RecurringNotificationsService(access),
      inject: [RecurringTasksAccess],
    },
    {
      provide: InboxService,
      useFactory: (em: EntityManager, issues: IssuesService) =>
        new InboxService(em, issues),
      inject: [EntityManager, IssuesService],
    },
    {
      provide: MonitorsService,
      useFactory: (em: EntityManager, workspaces: WorkspacesService) =>
        new MonitorsService(em, workspaces),
      inject: [EntityManager, WorkspacesService],
    },
    {
      provide: ArchitectureService,
      useFactory: (em: EntityManager, access: DocumentsAccess) =>
        new ArchitectureService(em, access),
      inject: [EntityManager, DocumentsAccess],
    },
    {
      provide: DrawingsService,
      useFactory: (em: EntityManager, documents: DocumentsService) =>
        new DrawingsService(em, documents),
      inject: [EntityManager, DocumentsService],
    },
    {
      provide: MonitorChecksService,
      useFactory: (em: EntityManager) => new MonitorChecksService(em),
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
    {
      provide: DriveFilesService,
      useFactory: (
        em: EntityManager,
        access: DocumentsAccess,
        documents: DocumentsService,
      ) =>
        new DriveFilesService(
          em,
          access,
          documents,
          E2E_STORAGE as unknown as AwsS3Service,
        ),
      inject: [EntityManager, DocumentsAccess, DocumentsService],
    },
    {
      provide: JwtStrategy,
      useFactory: () =>
        new JwtStrategy({
          get: (key: string) => (key === 'JWT_SECRET' ? TEST_JWT_SECRET : undefined),
        } as ConfigService),
    },
    {
      provide: APP_GUARD,
      useFactory: (reflector: Reflector) => new JwtAuthGuard(reflector),
      inject: [Reflector],
    },
  ],
})
class IssueBulkE2ETestModule {}

function getTestDatabaseConfig(databaseUrl: string) {
  let connection: URL;
  try {
    connection = new URL(databaseUrl);
  } catch {
    throw new Error(
      'ISSUE_PERSISTENCE_TEST_DATABASE_URL must be a valid local PostgreSQL URL',
    );
  }

  const databaseName = decodeURIComponent(connection.pathname.slice(1));
  const isLocalHost = new Set(['127.0.0.1', 'localhost', '::1']).has(connection.hostname);
  if (
    !['postgres:', 'postgresql:'].includes(connection.protocol) ||
    !isLocalHost ||
    databaseName !== 'circle_test' ||
    decodeURIComponent(connection.username) !== 'circle_test'
  ) {
    throw new Error(
      'Issue browser E2E only connects to the local circle_test database as circle_test',
    );
  }

  return {
    host: connection.hostname,
    port: Number(connection.port || 5432),
    dbName: databaseName,
    user: decodeURIComponent(connection.username),
    password: decodeURIComponent(connection.password),
  };
}

async function seedTestDatabase() {
  if (!testOrm) throw new Error('E2E database is not initialized');

  const em = testOrm.em.fork();
  em.persist([
    new Member({
      id: TEST_USER.id,
      email: TEST_USER.email,
      name: TEST_USER.name,
      role: TEST_USER.role,
    }),
    ...OTHER_USERS.map((user) => new Member(user)),
    new Workspace({
      id: 'workspace-test',
      name: 'Issue Browser E2E',
      slug: 'issue-browser-e2e',
      ownerId: TEST_USER.id,
      inviteCode: 'issue-browser-e2e-invite',
    }),
    new WorkspaceMember({
      id: 'workspace-member-owner',
      workspaceId: 'workspace-test',
      memberId: TEST_USER.id,
      role: 'Owner',
    }),
    new WorkspaceMember({
      id: 'workspace-member-assignee',
      workspaceId: 'workspace-test',
      memberId: 'member-workspace-only',
      role: 'Member',
    }),
    new WorkspaceMember({
      id: 'workspace-member-guest',
      workspaceId: 'workspace-test',
      memberId: 'member-guest',
      role: 'Guest',
    }),
    new Team({
      id: 'team-test',
      name: 'Test Team',
      icon: 'circle',
      workspaceId: 'workspace-test',
      estimateEnabled: true,
      estimateScale: 'fibonacci',
      estimateZero: true,
    }),
    new TeamMember({ teamId: 'team-test', memberId: TEST_USER.id }),
    new Project({
      id: 'project-test',
      name: 'Browser Test Project',
      teamId: 'team-test',
      leadId: TEST_USER.id,
    }),
    new IntegrationSubscription({
      workspaceId: 'workspace-test',
      scopeType: 'project',
      scopeId: 'project-test',
      channel: 'telegram',
      destinationId: '-1009990001',
      destinationName: 'Release room',
      eventFilter: [...DEFAULT_INTEGRATION_EVENT_FILTER],
      createdBy: TEST_USER.id,
    }),
    new IssueStatus({
      id: 'status-todo',
      teamId: 'team-test',
      name: 'Todo',
      color: '#777777',
      category: 'unstarted',
    }),
    new IssueStatus({
      id: 'status-started',
      teamId: 'team-test',
      name: 'In Progress',
      color: '#777777',
      category: 'started',
    }),
    ...[
      { identifier: 'ENG-1', estimate: 3 },
      { identifier: 'ENG-2', estimate: 5 },
      { identifier: 'ENG-3', estimate: undefined },
      { identifier: 'ENG-4', estimate: 0 },
    ].map(
      ({ identifier, estimate }, index) =>
        new Issue({
          id: `issue-${index + 1}`,
          identifier,
          title: `Browser test issue ${index + 1}`,
          creatorId: TEST_USER.id,
          teamId: 'team-test',
          statusId: 'status-todo',
          statusCategory: 'unstarted',
          priorityId: 'no-priority',
          estimate,
        }),
    ),
    new Notification({
      id: 'notification-test',
      issueIdentifier: 'ENG-1',
      userId: TEST_USER.id,
      actorId: 'member-workspace-only',
      type: 'comment',
      content: 'Commented on this issue',
    }),
  ]);
  await em.flush();
}

async function start() {
  if (process.env.CIRCLE_E2E_HARNESS !== '1' || process.env.NODE_ENV === 'production') {
    throw new Error(
      'The issue browser E2E API can only run in an explicit non-production test',
    );
  }

  const databaseUrl = process.env.ISSUE_PERSISTENCE_TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      'ISSUE_PERSISTENCE_TEST_DATABASE_URL must point to the local test database',
    );
  }

  const port = Number(process.env.CIRCLE_E2E_API_PORT || DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('CIRCLE_E2E_API_PORT must be a valid TCP port');
  }

  const schema = `issue_browser_e2e_${randomUUID().replaceAll('-', '')}`;
  testOrm = await MikroORM.init<PostgreSqlDriver>({
    driver: PostgreSqlDriver,
    ...getTestDatabaseConfig(databaseUrl),
    entities: ALL_ENTITIES,
    schema,
    allowGlobalContext: true,
    debug: false,
  });

  let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined;
  try {
    await testOrm.schema.create();
    await seedTestDatabase();

    app = await NestFactory.create(IssueBulkE2ETestModule, {
      abortOnError: false,
      logger: false,
    });
    app.setGlobalPrefix('circle/api');
    useDocumentsBodyLimit(app, '/circle/api');
    app.enableCors({ origin: 'http://127.0.0.1:3001', credentials: true });
    app.use((_request, _response, next) => {
      if (!testOrm) throw new Error('E2E database was closed while handling a request');
      RequestContext.create(testOrm.em, next);
    });
    await app.init();
    await app.listen(port, '127.0.0.1');
    process.stdout.write(`Issue browser E2E API listening on 127.0.0.1:${port}\n`);
  } catch (error) {
    await app?.close();
    try {
      await testOrm.schema.drop();
      await testOrm.schema.dropNamespace(schema);
    } finally {
      await testOrm.close(true);
      testOrm = undefined;
    }
    throw error;
  }

  let closing: Promise<void> | undefined;
  const close = () => {
    if (!closing) {
      closing = (async () => {
        await app?.close();
        if (testOrm) {
          try {
            await testOrm.schema.drop();
            await testOrm.schema.dropNamespace(schema);
          } finally {
            await testOrm.close(true);
            testOrm = undefined;
          }
        }
      })();
    }
    return closing;
  };

  process.once('SIGTERM', () => void close().then(() => process.exit(0)));
  process.once('SIGINT', () => void close().then(() => process.exit(0)));
}

void start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown startup error';
  process.stderr.write(`Issue browser E2E API failed to start: ${message}\n`);
  process.exitCode = 1;
});
