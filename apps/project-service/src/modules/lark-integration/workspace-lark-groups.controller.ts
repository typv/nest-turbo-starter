import { User } from '@app/common';
import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LinkLarkGroupDto } from './dto/link-lark-group.dto';
import { WorkspaceLarkGroupsService } from './workspace-lark-groups.service';
import { UpdateWorkspaceTelegramSubscriptionDto } from '../integrations/dto/update-workspace-telegram-subscription.dto';

@ApiTags('Workspace Lark integration')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/integrations/lark')
export class WorkspaceLarkGroupsController {
  constructor(private readonly service: WorkspaceLarkGroupsService) {}

  @Get()
  @ApiOperation({ summary: 'List Lark groups that follow the workspace targets' })
  get(@Param('workspaceId') workspaceId: string, @User('id') actorId: string) {
    return this.service.get(workspaceId, actorId);
  }

  @Get('chats')
  @ApiOperation({ summary: 'List the Lark groups the bot is in (im:chat:readonly)' })
  listChats(@Param('workspaceId') workspaceId: string, @User('id') actorId: string) {
    return this.service.listChats(workspaceId, actorId);
  }

  @Post()
  @ApiOperation({ summary: 'Link a Lark group to the workspace' })
  link(
    @Param('workspaceId') workspaceId: string,
    @User('id') actorId: string,
    @Body() dto: LinkLarkGroupDto,
  ) {
    return this.service.link(workspaceId, dto.chatId, actorId);
  }

  @Patch(':subscriptionId')
  @ApiOperation({ summary: 'Pause or resume a Lark group' })
  update(
    @Param('workspaceId') workspaceId: string,
    @Param('subscriptionId') subscriptionId: string,
    @User('id') actorId: string,
    @Body() dto: UpdateWorkspaceTelegramSubscriptionDto,
  ) {
    return this.service.update(workspaceId, subscriptionId, actorId, dto.status);
  }

  @Delete(':subscriptionId')
  @ApiOperation({ summary: 'Unlink a Lark group from the workspace' })
  remove(
    @Param('workspaceId') workspaceId: string,
    @Param('subscriptionId') subscriptionId: string,
    @User('id') actorId: string,
  ) {
    return this.service.remove(workspaceId, subscriptionId, actorId);
  }
}
