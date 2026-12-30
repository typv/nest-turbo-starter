import { Module } from '@nestjs/common';
import { LarkAgentConfigController } from './lark-agent-config.controller';
import { LarkAgentConfigService } from './lark-agent-config.service';
import { LarkAgentService } from './lark-agent.service';
import { LarkApiClient } from './lark-api.client';
import { LarkCommandService } from './lark-command.service';
import { LarkIntegrationController } from './lark-integration.controller';
import { LarkIntegrationGrpcController } from './lark-integration.grpc.controller';
import { LarkIntegrationService } from './lark-integration.service';
import { ProjectLarkGroupsController } from './project-lark-groups.controller';
import { ProjectLarkGroupsService } from './project-lark-groups.service';
import { WorkspaceLarkGroupsController } from './workspace-lark-groups.controller';
import { WorkspaceLarkGroupsService } from './workspace-lark-groups.service';
import { IssuesModule } from '../issues/issues.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [IssuesModule, WorkspacesModule],
  controllers: [
    LarkIntegrationController,
    LarkAgentConfigController,
    WorkspaceLarkGroupsController,
    ProjectLarkGroupsController,
    LarkIntegrationGrpcController,
  ],
  providers: [
    LarkIntegrationService,
    LarkCommandService,
    LarkAgentService,
    LarkAgentConfigService,
    LarkApiClient,
    WorkspaceLarkGroupsService,
    ProjectLarkGroupsService,
  ],
  exports: [LarkIntegrationService],
})
export class LarkIntegrationModule {}
