import { Module } from '@nestjs/common';
import { MonitorAlertsService } from './monitor-alerts.service';
import { MonitorCheckScheduler } from './monitor-check-scheduler';
import { MonitorChecksService } from './monitor-checks.service';
import { MonitorHistoryService } from './monitor-history.service';
import { MonitorsController, WorkspaceMonitorsController } from './monitors.controller';
import { MonitorsService } from './monitors.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  controllers: [WorkspaceMonitorsController, MonitorsController],
  providers: [
    MonitorsService,
    MonitorAlertsService,
    MonitorHistoryService,
    MonitorChecksService,
    MonitorCheckScheduler,
  ],
})
export class MonitorsModule {}
