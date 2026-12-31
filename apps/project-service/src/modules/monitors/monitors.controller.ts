import { User } from '@app/common';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UpdateMonitorAlertsDto } from './dto/monitor-alerts.dto';
import {
  MonitorFailuresQueryDto,
  MonitorHistoryQueryDto,
} from './dto/monitor-history.dto';
import {
  CreateMonitorDto,
  ListMonitorsQueryDto,
  UpdateMonitorDto,
} from './dto/monitor.dto';
import { MonitorAlertsService } from './monitor-alerts.service';
import { MonitorHistoryService } from './monitor-history.service';
import { MonitorsService } from './monitors.service';

@ApiTags('Workspace monitors')
@ApiBearerAuth()
@Controller('monitors')
export class WorkspaceMonitorsController {
  constructor(private readonly service: MonitorsService) {}

  @Get()
  @ApiOperation({ summary: 'List the projects of a workspace with their servers' })
  list(@Query() query: ListMonitorsQueryDto, @User('id') actorId: string) {
    return this.service.listWorkspace(query.workspaceId, actorId);
  }
}

@ApiTags('Project monitors')
@ApiBearerAuth()
@Controller('projects/:projectId/monitors')
export class MonitorsController {
  constructor(
    private readonly service: MonitorsService,
    private readonly alerts: MonitorAlertsService,
    private readonly history: MonitorHistoryService,
  ) {}

  @Get('alerts')
  @ApiOperation({ summary: 'Whom to tag when a server of the project goes down' })
  getAlerts(@Param('projectId') projectId: string, @User('id') actorId: string) {
    return this.alerts.get(projectId, actorId);
  }

  @Put('alerts')
  @ApiOperation({ summary: 'Choose whom to tag when a server goes down' })
  updateAlerts(
    @Param('projectId') projectId: string,
    @Body() dto: UpdateMonitorAlertsDto,
    @User('id') actorId: string,
  ) {
    return this.alerts.update(projectId, dto, actorId);
  }

  @Get()
  @ApiOperation({ summary: 'List the monitored servers of a project with their uptime' })
  list(@Param('projectId') projectId: string, @User('id') actorId: string) {
    return this.service.list(projectId, actorId);
  }

  @Post()
  @ApiOperation({ summary: 'Monitor a server' })
  create(
    @Param('projectId') projectId: string,
    @Body() dto: CreateMonitorDto,
    @User('id') actorId: string,
  ) {
    return this.service.create(projectId, dto, actorId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change, pause or resume a monitored server' })
  update(
    @Param('projectId') projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMonitorDto,
    @User('id') actorId: string,
  ) {
    return this.service.update(projectId, id, dto, actorId);
  }

  @Get(':id/hours')
  @ApiOperation({ summary: 'Checks and failures of a server by hour' })
  hours(
    @Param('projectId') projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: MonitorHistoryQueryDto,
    @User('id') actorId: string,
  ) {
    return this.history.hours(projectId, id, query.window, actorId);
  }

  @Get(':id/failures')
  @ApiOperation({ summary: 'Failed checks of a server with their reasons, newest first' })
  failures(
    @Param('projectId') projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: MonitorFailuresQueryDto,
    @User('id') actorId: string,
  ) {
    return this.history.failures(projectId, id, query, actorId);
  }

  @Get(':id/alerts')
  @ApiOperation({ summary: 'Whom to tag when this server goes down' })
  getMonitorAlerts(
    @Param('projectId') projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @User('id') actorId: string,
  ) {
    return this.alerts.getForMonitor(projectId, id, actorId);
  }

  @Put(':id/alerts')
  @ApiOperation({ summary: 'Give a server its own alert settings' })
  updateMonitorAlerts(
    @Param('projectId') projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMonitorAlertsDto,
    @User('id') actorId: string,
  ) {
    return this.alerts.updateForMonitor(projectId, id, dto, actorId);
  }

  @Delete(':id/alerts')
  @ApiOperation({ summary: 'Let a server follow the alert settings of the project' })
  resetMonitorAlerts(
    @Param('projectId') projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @User('id') actorId: string,
  ) {
    return this.alerts.updateForMonitor(projectId, id, null, actorId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Stop monitoring a server and delete its history' })
  remove(
    @Param('projectId') projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @User('id') actorId: string,
  ) {
    return this.service.remove(projectId, id, actorId);
  }
}
