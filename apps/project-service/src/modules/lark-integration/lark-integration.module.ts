import { Module } from '@nestjs/common';
import { LarkAgentService } from './lark-agent.service';
import { LarkCommandService } from './lark-command.service';
import { LarkIntegrationController } from './lark-integration.controller';
import { LarkIntegrationGrpcController } from './lark-integration.grpc.controller';
import { LarkIntegrationService } from './lark-integration.service';
import { IssuesModule } from '../issues/issues.module';

@Module({
  imports: [IssuesModule],
  controllers: [LarkIntegrationController, LarkIntegrationGrpcController],
  providers: [LarkIntegrationService, LarkCommandService, LarkAgentService],
  exports: [LarkIntegrationService],
})
export class LarkIntegrationModule {}
