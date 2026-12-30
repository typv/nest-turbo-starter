import { User } from '@app/common';
import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateTelegramMembersDto } from './dto/update-telegram-members.dto';
import { WorkspaceTelegramMembersService } from './workspace-telegram-members.service';

@ApiTags('Workspace Telegram integration')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/integrations/telegram/members')
export class WorkspaceTelegramMembersController {
  constructor(private readonly service: WorkspaceTelegramMembersService) {}

  @Get()
  @ApiOperation({ summary: 'List members with their Telegram username' })
  list(@Param('workspaceId') workspaceId: string, @User('id') actorId: string) {
    return this.service.list(workspaceId, actorId);
  }

  @Put()
  @ApiOperation({ summary: 'Set or clear the Telegram username of members' })
  update(
    @Param('workspaceId') workspaceId: string,
    @Body() dto: UpdateTelegramMembersDto,
    @User('id') actorId: string,
  ) {
    return this.service.update(workspaceId, dto, actorId);
  }
}
