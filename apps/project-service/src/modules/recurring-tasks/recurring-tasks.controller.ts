import { User } from '@app/common';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateRecurringTaskDto,
  RecurringHistoryQueryDto,
  UpdateRecurringTaskDto,
} from './dto/recurring-task.dto';
import { RecurringCompletionsService } from './recurring-completions.service';
import { RecurringNotificationsService } from './recurring-notifications.service';
import { RecurringTasksService } from './recurring-tasks.service';
import { TargetNotificationsDto } from '../targets/dto/target-notifications.dto';
import { TargetWorkspaceQueryDto } from '../targets/dto/target.dto';

@ApiTags('Recurring tasks')
@Controller('recurring-tasks')
export class RecurringTasksController {
  constructor(
    private readonly tasks: RecurringTasksService,
    private readonly completions: RecurringCompletionsService,
    private readonly notifications: RecurringNotificationsService,
  ) {}

  @ApiOperation({ summary: 'List recurring tasks with their open periods' })
  @Get()
  list(@Query() query: TargetWorkspaceQueryDto, @User('id') memberId: string) {
    return this.tasks.list(query.workspaceId, memberId);
  }

  @ApiOperation({ summary: 'Create a daily, monthly or yearly task' })
  @Post()
  create(@Body() dto: CreateRecurringTaskDto, @User('id') memberId: string) {
    return this.tasks.create(dto, memberId);
  }

  @ApiOperation({ summary: 'Change the details of a task; its frequency stays' })
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateRecurringTaskDto,
    @User('id') memberId: string,
  ) {
    return this.tasks.update(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Delete a task and its history' })
  @Delete(':id')
  remove(@Param('id') id: string, @User('id') memberId: string) {
    return this.tasks.remove(id, memberId);
  }

  @ApiOperation({ summary: 'Set which groups are reminded of a task, and when' })
  @Put(':id/notifications')
  saveNotifications(
    @Param('id') id: string,
    @Body() dto: TargetNotificationsDto,
    @User('id') memberId: string,
  ) {
    return this.notifications.save(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Get the periods of a task, newest first' })
  @Get(':id/history')
  history(
    @Param('id') id: string,
    @Query() query: RecurringHistoryQueryDto,
    @User('id') memberId: string,
  ) {
    return this.completions.history(id, query.before, memberId);
  }

  @ApiOperation({ summary: 'Mark a task as done in a period' })
  @Put(':id/periods/:period')
  complete(
    @Param('id') id: string,
    @Param('period') period: string,
    @User('id') memberId: string,
  ) {
    return this.completions.complete(id, period, memberId);
  }

  @ApiOperation({ summary: 'Mark a task as not done in a period' })
  @Delete(':id/periods/:period')
  reopen(
    @Param('id') id: string,
    @Param('period') period: string,
    @User('id') memberId: string,
  ) {
    return this.completions.reopen(id, period, memberId);
  }
}
