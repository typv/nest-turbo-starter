import { Module } from '@nestjs/common';
import { TargetEntriesService } from './target-entries.service';
import { TargetReminderScheduler } from './target-reminder-scheduler';
import { TargetReminderSettingsService } from './target-reminder-settings.service';
import { TargetRemindersService } from './target-reminders.service';
import { TargetsAccess } from './targets-access';
import { TargetsController } from './targets.controller';
import { TargetsService } from './targets.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  controllers: [TargetsController],
  providers: [
    TargetsAccess,
    TargetsService,
    TargetEntriesService,
    TargetReminderSettingsService,
    TargetRemindersService,
    TargetReminderScheduler,
  ],
})
export class TargetsModule {}
