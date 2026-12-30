import { User } from '@app/common';
import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateLarkAgentConfigDto } from './dto/update-lark-agent-config.dto';
import { LarkAgentConfigService } from './lark-agent-config.service';

@ApiTags('Workspace Lark integration')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/lark-agent-config')
export class LarkAgentConfigController {
  constructor(private readonly service: LarkAgentConfigService) {}

  @Get()
  @ApiOperation({ summary: 'Get the settings of the workspace Lark agent' })
  get(@Param('workspaceId') workspaceId: string, @User('id') actorId: string) {
    return this.service.get(workspaceId, actorId);
  }

  @Put()
  @ApiOperation({ summary: 'Replace the settings of the workspace Lark agent' })
  update(
    @Param('workspaceId') workspaceId: string,
    @User('id') actorId: string,
    @Body() dto: UpdateLarkAgentConfigDto,
  ) {
    return this.service.update(workspaceId, actorId, dto);
  }
}
