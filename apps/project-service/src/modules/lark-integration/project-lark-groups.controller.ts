import { User } from '@app/common';
import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LinkLarkGroupDto } from './dto/link-lark-group.dto';
import { ProjectLarkGroupsService } from './project-lark-groups.service';
import { UpdateWorkspaceTelegramSubscriptionDto } from '../integrations/dto/update-workspace-telegram-subscription.dto';

@ApiTags('Project Lark integration')
@ApiBearerAuth()
@Controller('projects/:projectId/integrations/lark')
export class ProjectLarkGroupsController {
  constructor(private readonly service: ProjectLarkGroupsService) {}

  @Get()
  @ApiOperation({ summary: 'List Lark groups that are told about the project servers' })
  get(@Param('projectId') projectId: string, @User('id') actorId: string) {
    return this.service.get(projectId, actorId);
  }

  @Get('chats')
  @ApiOperation({ summary: 'List the Lark groups the bot is in (im:chat:readonly)' })
  listChats(@Param('projectId') projectId: string, @User('id') actorId: string) {
    return this.service.listChats(projectId, actorId);
  }

  @Post()
  @ApiOperation({ summary: 'Link a Lark group to the project' })
  link(
    @Param('projectId') projectId: string,
    @User('id') actorId: string,
    @Body() dto: LinkLarkGroupDto,
  ) {
    return this.service.link(projectId, dto.chatId, actorId);
  }

  @Patch(':subscriptionId')
  @ApiOperation({ summary: 'Pause or resume a Lark group' })
  update(
    @Param('projectId') projectId: string,
    @Param('subscriptionId') subscriptionId: string,
    @User('id') actorId: string,
    @Body() dto: UpdateWorkspaceTelegramSubscriptionDto,
  ) {
    return this.service.update(projectId, subscriptionId, actorId, dto.status);
  }

  @Delete(':subscriptionId')
  @ApiOperation({ summary: 'Unlink a Lark group from the project' })
  remove(
    @Param('projectId') projectId: string,
    @Param('subscriptionId') subscriptionId: string,
    @User('id') actorId: string,
  ) {
    return this.service.remove(projectId, subscriptionId, actorId);
  }
}
