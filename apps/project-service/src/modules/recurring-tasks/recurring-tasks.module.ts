import { Module } from '@nestjs/common';
import { RecurringCompletionsService } from './recurring-completions.service';
import { RecurringNotificationsService } from './recurring-notifications.service';
import { RecurringReminderScheduler } from './recurring-reminder-scheduler';
import { RecurringRemindersService } from './recurring-reminders.service';
import { RecurringTasksAccess } from './recurring-tasks-access';
import { RecurringTasksController } from './recurring-tasks.controller';
import { RecurringTasksService } from './recurring-tasks.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  controllers: [RecurringTasksController],
  providers: [
    RecurringTasksAccess,
    RecurringTasksService,
    RecurringCompletionsService,
    RecurringNotificationsService,
    RecurringRemindersService,
    RecurringReminderScheduler,
  ],
})
export class RecurringTasksModule {}
