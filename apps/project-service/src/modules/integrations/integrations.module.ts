import { Module } from '@nestjs/common';
import { IntegrationDeliveryGrpcController } from './integration-delivery.grpc.controller';
import { IntegrationDeliveryService } from './integration-delivery.service';
import { IntegrationLinkCodeService } from './integration-link-code.service';
import { ProjectTelegramIntegrationController } from './project-telegram-integration.controller';
import { ProjectTelegramIntegrationService } from './project-telegram-integration.service';
import { WorkspaceTelegramIntegrationController } from './workspace-telegram-integration.controller';
import { WorkspaceTelegramIntegrationService } from './workspace-telegram-integration.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  controllers: [
    IntegrationDeliveryGrpcController,
    ProjectTelegramIntegrationController,
    WorkspaceTelegramIntegrationController,
  ],
  providers: [
    IntegrationDeliveryService,
    IntegrationLinkCodeService,
    ProjectTelegramIntegrationService,
    WorkspaceTelegramIntegrationService,
  ],
  exports: [IntegrationDeliveryService, IntegrationLinkCodeService],
})
export class IntegrationsModule {}
