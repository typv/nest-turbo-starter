import { Module } from '@nestjs/common';
import { MonitorCheckScheduler } from './monitor-check-scheduler';
import { MonitorChecksService } from './monitor-checks.service';
import { MonitorsController, WorkspaceMonitorsController } from './monitors.controller';
import { MonitorsService } from './monitors.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  controllers: [WorkspaceMonitorsController, MonitorsController],
  providers: [MonitorsService, MonitorChecksService, MonitorCheckScheduler],
})
export class MonitorsModule {}
