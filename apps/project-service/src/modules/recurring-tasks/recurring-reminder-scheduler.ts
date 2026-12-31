import { EntityManager, RequestContext } from '@mikro-orm/core';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { RecurringRemindersService } from './recurring-reminders.service';

const CHECK_INTERVAL_MS = 60_000;

@Injectable()
export class RecurringReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecurringReminderScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly em: EntityManager,
    private readonly reminders: RecurringRemindersService,
  ) {}

  onModuleInit() {
    void this.tick();
    this.timer = setInterval(() => void this.tick(), CHECK_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await RequestContext.create(this.em, () => this.reminders.dispatchDue(new Date()));
    } catch (error) {
      const detail = error instanceof Error ? error.stack : String(error);
      this.logger.error('Recurring task reminder check failed', detail);
    } finally {
      this.running = false;
    }
  }
}
