import { User } from '@app/common';
import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  TargetNotificationsDto,
  TargetTimezoneDto,
} from './dto/target-notifications.dto';
import { TargetWorkspaceQueryDto } from './dto/target.dto';
import { TargetNotificationsService } from './target-notifications.service';

@ApiTags('Targets')
@Controller('targets')
export class TargetNotificationsController {
  constructor(private readonly notifications: TargetNotificationsService) {}

  @ApiOperation({ summary: 'Get the notifications of each target and their time zone' })
  @Get('notifications')
  list(@Query() query: TargetWorkspaceQueryDto, @User('id') memberId: string) {
    return this.notifications.list(query.workspaceId, memberId);
  }

  @ApiOperation({ summary: 'Set the time zone of the reminders of a workspace' })
  @Put('notifications/timezone')
  setTimezone(
    @Query() query: TargetWorkspaceQueryDto,
    @Body() dto: TargetTimezoneDto,
    @User('id') memberId: string,
  ) {
    return this.notifications.setTimezone(query.workspaceId, dto, memberId);
  }

  @ApiOperation({ summary: 'Set who is told about a target, and when' })
  @Put(':id/notifications')
  save(
    @Param('id') id: string,
    @Body() dto: TargetNotificationsDto,
    @User('id') memberId: string,
  ) {
    return this.notifications.save(id, dto, memberId);
  }
}
