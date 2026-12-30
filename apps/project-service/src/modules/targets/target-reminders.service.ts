import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { DEFAULT_TIMEZONE, localDate } from './local-clock';
import { latestDueSlot } from './reminder-slot';
import { targetsPath } from './target-events';
import { isOverdue } from './target-progress';
import { loadTargetTotals } from './target-totals';
import {
  IntegrationDelivery,
  IntegrationEvent,
  Member,
  Target,
  TargetNotificationConfig,
  type TargetReminderEventPayload,
  TargetReminderSettings,
  Workspace,
  WorkspaceLarkMember,
  WorkspaceMember,
} from '../../data-access';
import { cancelDelivery } from '../integrations/integration-delivery-transitions';
import {
  findTargetRecipients,
  publishTargetEvent,
} from '../integrations/integration-event-publisher';

const REMINDER = 'target.reminder';

/** Queues one message per target whose reminder time has passed, until it is reached. */
@Injectable()
export class TargetRemindersService {
  private readonly logger = new Logger(TargetRemindersService.name);

  constructor(private readonly em: EntityManager) {}

  async dispatchDue(now: Date): Promise<void> {
    const enabled = await this.em.find(
      TargetNotificationConfig,
      { remindersEnabled: true },
      { orderBy: { targetId: 'asc' }, disableIdentityMap: true },
    );
    const settings = await this.em.find(
      TargetReminderSettings,
      { workspaceId: { $in: [...new Set(enabled.map((item) => item.workspaceId))] } },
      { disableIdentityMap: true },
    );
    const timezones = new Map(settings.map((item) => [item.workspaceId, item.timezone]));
    const due = enabled.filter((config) => {
      const timezone = timezones.get(config.workspaceId) ?? DEFAULT_TIMEZONE;
      return this.dueSlot(config, timezone, now) !== null;
    });
    for (const { targetId } of due) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- one short transaction per target
        await this.em.transactional((tx) => this.remind(tx, targetId, now), {
          clear: true,
        });
      } catch (error) {
        // One target must not hold back the others; this one is retried next time.
        const detail = error instanceof Error ? error.stack : String(error);
        this.logger.error(`Reminder of target ${targetId} failed`, detail);
      }
    }
  }

  private dueSlot(config: TargetNotificationConfig, timezone: string, now: Date) {
    const slot = latestDueSlot(config.times, now, timezone);
    return slot !== null && slot > config.lastSlot ? slot : null;
  }

  private async remind(tx: EntityManager, targetId: string, now: Date) {
    // It may have changed, or another instance may have sent this slot.
    const config = await tx.findOne(
      TargetNotificationConfig,
      { targetId, remindersEnabled: true },
      { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
    );
    if (!config) return;
    const { workspaceId } = config;
    // Changing the time zone also resets the slot, so it is only safe to read once the
    // lock is held.
    const settings = await tx.findOne(TargetReminderSettings, { workspaceId });
    const timezone = settings?.timezone ?? DEFAULT_TIMEZONE;
    const slot = this.dueSlot(config, timezone, now);
    if (!slot) return;
    config.lastSlot = slot;

    // Deleted workspaces are left out by the entity's default filter.
    const workspace = await tx.findOne(Workspace, { id: workspaceId });
    const target = await tx.findOne(Target, { id: targetId, archivedAt: null });
    if (!workspace || !target) return;
    const progress = await this.progress(tx, target, localDate(now, timezone));
    if (progress.achieved >= progress.total) return;
    const recipients = await findTargetRecipients(
      tx,
      workspaceId,
      REMINDER,
      config.groupIds,
    );
    if (recipients.length === 0) return;

    await this.cancelUnsentReminders(
      tx,
      targetId,
      recipients.map((recipient) => recipient.id),
      now,
    );
    publishTargetEvent(
      tx,
      {
        workspaceId,
        eventType: REMINDER,
        actorId: 'system',
        payload: {
          targetId,
          workspaceName: workspace.name,
          targets: [progress],
          moreCount: 0,
          mentions: await this.mentions(tx, config),
          path: targetsPath(workspace),
        },
      },
      recipients,
    );
  }

  private async progress(
    tx: EntityManager,
    target: Target,
    today: string,
  ): Promise<TargetReminderEventPayload['targets'][number]> {
    const totals = await loadTargetTotals(tx, [target.id]);
    const { achieved } = totals.get(target.id)!;
    const targetValue = Number(target.targetValue);
    const dueDate = target.dueDate ?? null;
    return {
      label: target.label,
      unit: target.unit,
      achieved,
      total: targetValue,
      dueDate,
      overdue: isOverdue({ targetValue, achieved, dueDate }, today),
    };
  }

  /** The chosen people who are still in the workspace and have a Lark account set. */
  private async mentions(
    tx: EntityManager,
    { workspaceId, mentionMemberIds }: TargetNotificationConfig,
  ): Promise<TargetReminderEventPayload['mentions']> {
    if (mentionMemberIds.length === 0) return [];
    const chosen = { workspaceId, memberId: { $in: mentionMemberIds } };
    // Account ids are typed in by hand, and Lark reads "all" as everyone in the group.
    const accounts = await tx.find(WorkspaceLarkMember, {
      ...chosen,
      openId: { $ne: 'all' },
    });
    const memberships = await tx.find(WorkspaceMember, chosen);
    const members = await tx.find(Member, {
      id: { $in: memberships.map((membership) => membership.memberId) },
    });
    const openIds = new Map(accounts.map((item) => [item.memberId, item.openId]));
    const names = new Map(members.map((member) => [member.id, member.name]));
    return mentionMemberIds.flatMap((id) => {
      const openId = openIds.get(id);
      const name = names.get(id);
      return openId && name ? [{ name, openId }] : [];
    });
  }

  /** While a group is unreachable, only the newest reminder of a target is worth keeping. */
  private async cancelUnsentReminders(
    tx: EntityManager,
    targetId: string,
    subscriptionIds: string[],
    now: Date,
  ) {
    const pending = await tx.find(IntegrationDelivery, {
      subscriptionId: { $in: subscriptionIds },
      status: 'pending',
      $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }],
    });
    const events = await tx.find(
      IntegrationEvent,
      { id: { $in: pending.map((delivery) => delivery.eventId) }, eventType: REMINDER },
      { fields: ['id', 'payload'] },
    );
    const superseded = new Set(
      events
        .filter(({ payload }) => 'targetId' in payload && payload.targetId === targetId)
        .map((event) => event.id),
    );
    for (const delivery of pending) {
      if (superseded.has(delivery.eventId)) cancelDelivery(delivery, 'superseded');
    }
  }
}
