import { EntityManager, RequestContext } from '@mikro-orm/core';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MonitorChecksService } from './monitor-checks.service';

const CHECK_INTERVAL_MS = 60_000;

@Injectable()
export class MonitorCheckScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MonitorCheckScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly em: EntityManager,
    private readonly checks: MonitorChecksService,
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
    if (this.running) {
      this.logger.warn('Skipped a round of server checks: the previous one is running');
      return;
    }
    this.running = true;
    try {
      await RequestContext.create(this.em, () => this.checks.run(new Date()));
    } catch (error) {
      const detail = error instanceof Error ? error.stack : String(error);
      this.logger.error('Server checks failed', detail);
    } finally {
      this.running = false;
    }
  }
}
