import { Module } from '@nestjs/common';
import { LarkAgentConfigController } from './lark-agent-config.controller';
import { LarkAgentConfigService } from './lark-agent-config.service';
import { LarkAgentService } from './lark-agent.service';
import { LarkCommandService } from './lark-command.service';
import { LarkIntegrationController } from './lark-integration.controller';
import { LarkIntegrationGrpcController } from './lark-integration.grpc.controller';
import { LarkIntegrationService } from './lark-integration.service';
import { IssuesModule } from '../issues/issues.module';

@Module({
  imports: [IssuesModule],
  controllers: [
    LarkIntegrationController,
    LarkAgentConfigController,
    LarkIntegrationGrpcController,
  ],
  providers: [
    LarkIntegrationService,
    LarkCommandService,
    LarkAgentService,
    LarkAgentConfigService,
  ],
  exports: [LarkIntegrationService],
})
export class LarkIntegrationModule {}
