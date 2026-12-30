import { Module } from '@nestjs/common';
import { TargetEntriesService } from './target-entries.service';
import { TargetNotificationsController } from './target-notifications.controller';
import { TargetNotificationsService } from './target-notifications.service';
import { TargetReminderScheduler } from './target-reminder-scheduler';
import { TargetRemindersService } from './target-reminders.service';
import { TargetsAccess } from './targets-access';
import { TargetsController } from './targets.controller';
import { TargetsService } from './targets.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  controllers: [TargetNotificationsController, TargetsController],
  providers: [
    TargetsAccess,
    TargetsService,
    TargetEntriesService,
    TargetNotificationsService,
    TargetRemindersService,
    TargetReminderScheduler,
  ],
})
export class TargetsModule {}
