import { User } from '@app/common';
import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateWorkspaceTelegramSubscriptionDto } from './dto/update-workspace-telegram-subscription.dto';
import { WorkspaceTelegramIntegrationService } from './workspace-telegram-integration.service';

@ApiTags('Workspace Telegram integration')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/integrations/telegram')
export class WorkspaceTelegramIntegrationController {
  constructor(private readonly service: WorkspaceTelegramIntegrationService) {}

  @Get()
  @ApiOperation({ summary: 'List Telegram groups that follow the workspace targets' })
  list(@Param('workspaceId') workspaceId: string, @User('id') actorId: string) {
    return this.service.list(workspaceId, actorId);
  }

  @Post('link-codes')
  @ApiOperation({ summary: 'Create a one-time code to link a Telegram group' })
  createLinkCode(@Param('workspaceId') workspaceId: string, @User('id') actorId: string) {
    return this.service.createLinkCode(workspaceId, actorId);
  }

  @Patch(':subscriptionId')
  @ApiOperation({ summary: 'Pause or resume a Telegram group' })
  update(
    @Param('workspaceId') workspaceId: string,
    @Param('subscriptionId') subscriptionId: string,
    @User('id') actorId: string,
    @Body() dto: UpdateWorkspaceTelegramSubscriptionDto,
  ) {
    return this.service.update(workspaceId, subscriptionId, actorId, dto.status);
  }

  @Delete(':subscriptionId')
  @ApiOperation({ summary: 'Unlink a Telegram group from the workspace' })
  remove(
    @Param('workspaceId') workspaceId: string,
    @Param('subscriptionId') subscriptionId: string,
    @User('id') actorId: string,
  ) {
    return this.service.remove(workspaceId, subscriptionId, actorId);
  }
}
