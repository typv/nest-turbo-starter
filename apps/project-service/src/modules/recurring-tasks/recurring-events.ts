import { EntityManager, type FilterQuery } from '@mikro-orm/core';
import {
  IntegrationDelivery,
  IntegrationEvent,
  type RecurringTask,
} from '../../data-access';
import { cancelDelivery } from '../integrations/integration-delivery-transitions';
import { RECURRING_REMINDER_EVENT_TYPE } from '../integrations/integration-event-catalog';

/**
 * Withdraws reminders of a task that no bot is sending yet, of one period or of all. The
 * caller holds the lock of the task, so none is queued meanwhile.
 */
export async function cancelUnsentReminders(
  tx: EntityManager,
  { id: taskId, workspaceId }: RecurringTask,
  now: Date,
  reason: string,
  period?: string,
) {
  const events = await tx.find(
    IntegrationEvent,
    {
      workspaceId,
      eventType: RECURRING_REMINDER_EVENT_TYPE,
      payload: { taskId, ...(period ? { period } : {}) },
    } as FilterQuery<IntegrationEvent>,
    { fields: ['id'] },
  );
  if (events.length === 0) return;
  const pending = await tx.find(IntegrationDelivery, {
    eventId: { $in: events.map((event) => event.id) },
    status: 'pending',
    $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }],
  });
  for (const delivery of pending) cancelDelivery(delivery, reason);
}
