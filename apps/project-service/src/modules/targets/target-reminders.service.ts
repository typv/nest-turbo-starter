import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { localDate } from './local-clock';
import { latestDueSlot } from './reminder-slot';
import { targetsPath } from './target-events';
import { isOverdue } from './target-progress';
import { loadTargetTotals } from './target-totals';
import {
  IntegrationDelivery,
  IntegrationEvent,
  Target,
  type TargetReminderEventPayload,
  TargetReminderSettings,
  Workspace,
} from '../../data-access';
import { cancelDelivery } from '../integrations/integration-delivery-transitions';
import {
  findWorkspaceRecipients,
  publishTargetEvent,
} from '../integrations/integration-event-publisher';

/** Telegram messages hold about this many targets. */
const MAX_LISTED_TARGETS = 20;
const REMINDER = 'target.reminder';

/** Queues one message per workspace listing its running targets, at the chosen times. */
@Injectable()
export class TargetRemindersService {
  private readonly logger = new Logger(TargetRemindersService.name);

  constructor(private readonly em: EntityManager) {}

  async dispatchDue(now: Date): Promise<void> {
    const enabled = await this.em.find(
      TargetReminderSettings,
      { enabled: true },
      { disableIdentityMap: true },
    );
    const due = enabled.filter((settings) => this.dueSlot(settings, now) !== null);
    for (const { workspaceId } of due) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- one short transaction per workspace
        await this.em.transactional((tx) => this.remind(tx, workspaceId, now), {
          clear: true,
        });
      } catch (error) {
        // One workspace must not hold back the others; this one is retried next time.
        const detail = error instanceof Error ? error.stack : String(error);
        this.logger.error(`Target reminder failed for workspace ${workspaceId}`, detail);
      }
    }
  }

  private dueSlot(settings: TargetReminderSettings, now: Date) {
    const slot = latestDueSlot(settings.times, now, settings.timezone);
    return slot !== null && slot > settings.lastSlot ? slot : null;
  }

  private async remind(tx: EntityManager, workspaceId: string, now: Date) {
    // The settings may have changed, or another instance may have sent this slot.
    const settings = await tx.findOne(
      TargetReminderSettings,
      { workspaceId, enabled: true },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
    const slot = settings && this.dueSlot(settings, now);
    if (!slot) return;
    settings.lastSlot = slot;

    // Deleted workspaces are left out by the entity's default filter.
    const workspace = await tx.findOne(Workspace, { id: workspaceId });
    if (!workspace) return;
    const recipients = await findWorkspaceRecipients(tx, workspaceId, REMINDER);
    if (recipients.length === 0) return;
    const running = await this.runningTargets(tx, workspaceId, now, settings.timezone);
    if (running.length === 0) return;

    await this.cancelUnsentReminders(
      tx,
      recipients.map((recipient) => recipient.id),
      now,
    );
    await publishTargetEvent(tx, {
      workspaceId,
      eventType: REMINDER,
      actorId: 'system',
      payload: {
        workspaceName: workspace.name,
        targets: running.slice(0, MAX_LISTED_TARGETS),
        moreCount: Math.max(0, running.length - MAX_LISTED_TARGETS),
        path: targetsPath(workspace),
      },
    });
  }

  /** Targets still to be met, those due first (so overdue ones lead) at the top. */
  private async runningTargets(
    tx: EntityManager,
    workspaceId: string,
    now: Date,
    timezone: string,
  ): Promise<TargetReminderEventPayload['targets']> {
    const targets = await tx.find(
      Target,
      { workspaceId, archivedAt: null },
      { orderBy: { dueDate: 'asc nulls last', createdAt: 'asc', id: 'asc' } },
    );
    const totals = await loadTargetTotals(
      tx,
      targets.map((target) => target.id),
    );
    const today = localDate(now, timezone);
    return targets
      .map((target) => {
        const progress = {
          targetValue: Number(target.targetValue),
          achieved: totals.get(target.id)!.achieved,
          dueDate: target.dueDate ?? null,
        };
        return {
          label: target.label,
          unit: target.unit,
          achieved: progress.achieved,
          total: progress.targetValue,
          dueDate: progress.dueDate,
          overdue: isOverdue(progress, today),
        };
      })
      .filter((target) => target.achieved < target.total);
  }

  /** While Telegram is unreachable, only the newest reminder is worth keeping. */
  private async cancelUnsentReminders(
    tx: EntityManager,
    subscriptionIds: string[],
    now: Date,
  ) {
    const pending = await tx.find(IntegrationDelivery, {
      subscriptionId: { $in: subscriptionIds },
      status: 'pending',
      $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }],
    });
    const reminders = await tx.find(
      IntegrationEvent,
      { id: { $in: pending.map((delivery) => delivery.eventId) }, eventType: REMINDER },
      { fields: ['id'] },
    );
    const reminderIds = new Set(reminders.map((event) => event.id));
    for (const delivery of pending) {
      if (reminderIds.has(delivery.eventId)) cancelDelivery(delivery, 'superseded');
    }
  }
}
