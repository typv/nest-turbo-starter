import { User } from '@app/common';
import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateLarkIntegrationDto } from './dto/update-lark-integration.dto';
import { LarkIntegrationService } from './lark-integration.service';

@ApiTags('Workspace Lark integration')
@ApiBearerAuth()
@Controller('workspaces/:workspaceId/lark-integration')
export class LarkIntegrationController {
  constructor(private readonly service: LarkIntegrationService) {}

  @Get()
  @ApiOperation({ summary: 'Get workspace Lark notification settings' })
  get(@Param('workspaceId') workspaceId: string, @User('id') actorId: string) {
    return this.service.get(workspaceId, actorId);
  }

  @Get('messages')
  @ApiOperation({
    summary: 'Read recent messages of the configured Lark group (im:message:readonly)',
  })
  messages(
    @Param('workspaceId') workspaceId: string,
    @User('id') actorId: string,
    @Query('startTime') startTime?: string,
    @Query('endTime') endTime?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const toNumber = (value?: string) => {
      const parsed = value === undefined ? NaN : Number(value);
      return Number.isFinite(parsed) ? parsed : undefined;
    };
    return this.service.listMessages(workspaceId, actorId, {
      startTime: toNumber(startTime),
      endTime: toNumber(endTime),
      pageSize: toNumber(pageSize),
    });
  }

  @Put()
  @ApiOperation({
    summary: 'Update workspace Lark notification settings and member mappings',
  })
  update(
    @Param('workspaceId') workspaceId: string,
    @User('id') actorId: string,
    @Body() dto: UpdateLarkIntegrationDto,
  ) {
    return this.service.update(workspaceId, actorId, dto);
  }
}
