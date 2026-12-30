import type { TelegramSubscription } from '@/services/project-telegram-integration.service';
import type { TargetNotifications } from '@/services/targets.service';

export const MAX_REMINDER_TIMES = 24;

/** Browsers may still list this zone by its former name. */
const RENAMED_ZONES: Record<string, string> = { 'Asia/Saigon': 'Asia/Ho_Chi_Minh' };

/** Every time zone of the browser, always including the current one. */
export function timeZoneOptions(
   current: string,
   supported: string[] = Intl.supportedValuesOf('timeZone')
): string[] {
   const zones = supported.map((zone) => RENAMED_ZONES[zone] ?? zone);
   return [...new Set([...zones, 'UTC', current])].sort();
}

export type ReminderTimeProblem = 'duplicate' | 'tooMany';

export function reminderTimeProblem(times: string[], added: string): ReminderTimeProblem | null {
   if (times.includes(added)) return 'duplicate';
   return times.length >= MAX_REMINDER_TIMES ? 'tooMany' : null;
}

export interface TargetGroup extends TelegramSubscription {
   channel: 'lark' | 'telegram';
}

/** Of a target that was never configured. */
export const NO_NOTIFICATIONS: TargetNotifications = {
   groupIds: [],
   remindersEnabled: false,
   times: ['09:00'],
   mentionMemberIds: [],
};

/** What to save: saving replaces everything, and unknown groups would be rejected. */
export function toNotificationsInput(
   { groupIds, remindersEnabled, times, mentionMemberIds }: TargetNotifications,
   groups: TargetGroup[]
): TargetNotifications {
   const chosen = groups.filter(({ id }) => groupIds.includes(id));
   const canMention = chosen.some(({ channel }) => channel === 'lark');
   return {
      groupIds: chosen.map(({ id }) => id),
      remindersEnabled: remindersEnabled && chosen.length > 0,
      times,
      mentionMemberIds: canMention ? mentionMemberIds : [],
   };
}

/** The chosen groups that messages can be sent to right now. */
export function reachedGroups(
   groupIds: string[],
   groups: TargetGroup[],
   isLarkEnabled: boolean
): TargetGroup[] {
   return groups.filter(
      ({ id, channel, status }) =>
         groupIds.includes(id) && status === 'active' && (channel !== 'lark' || isLarkEnabled)
   );
}

const MAX_SUMMARY_ITEMS = 2;

/** "An, Binh +3" */
export function summarize(items: string[]): string {
   const shown = items.slice(0, MAX_SUMMARY_ITEMS).join(', ');
   const hidden = items.length - MAX_SUMMARY_ITEMS;
   return hidden > 0 ? `${shown} +${hidden}` : shown;
}
