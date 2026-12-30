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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateMonitorDto,
  ListMonitorsQueryDto,
  UpdateMonitorDto,
} from './dto/monitor.dto';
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
  constructor(private readonly service: MonitorsService) {}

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
