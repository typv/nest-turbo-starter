import assert from 'node:assert/strict';
import test from 'node:test';
import type { TargetNotifications } from '@/services/targets.service';
import {
   reachedGroups,
   reminderTimeProblem,
   summarize,
   type TargetGroup,
   timeZoneOptions,
   toNotificationsInput,
} from './target-reminders';

const group = (id: string, changes: Partial<TargetGroup> = {}): TargetGroup => ({
   id,
   channel: 'telegram',
   chatTitle: id,
   status: 'active',
   eventFilter: [],
   lastErrorCode: null,
   createdAt: '2027-01-01T00:00:00.000Z',
   updatedAt: '2027-01-01T00:00:00.000Z',
   ...changes,
});
const telegram = group('telegram-1');
const lark = group('lark-1', { channel: 'lark' });

const notifications = (changes: Partial<TargetNotifications> = {}): TargetNotifications => ({
   groupIds: ['telegram-1', 'lark-1'],
   remindersEnabled: true,
   times: ['09:00'],
   mentionMemberIds: ['an'],
   ...changes,
});

test('Vietnam is listed once, by its current name', () => {
   const zones = timeZoneOptions('Asia/Ho_Chi_Minh', ['Europe/Paris', 'Asia/Saigon']);
   assert.deepEqual(zones, ['Asia/Ho_Chi_Minh', 'Europe/Paris', 'UTC']);
});

test('the saved time zone can always be chosen again', () => {
   assert.ok(timeZoneOptions('Etc/GMT+5', []).includes('Etc/GMT+5'));
   assert.ok(timeZoneOptions('UTC').length > 100);
});

test('a time is added once, up to 24 times a day', () => {
   assert.equal(reminderTimeProblem(['09:00'], '17:30'), null);
   assert.equal(reminderTimeProblem(['09:00'], '09:00'), 'duplicate');
   const day = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);
   assert.equal(reminderTimeProblem(day, '09:30'), 'tooMany');
});

test('unlinked groups and fields the API does not know are not saved', () => {
   const saved = { ...notifications({ groupIds: ['gone', 'lark-1'] }), targetId: '1' };
   assert.deepEqual(
      toNotificationsInput(saved, [telegram, lark]),
      notifications({ groupIds: ['lark-1'] })
   );
});

test('nobody is mentioned without a Lark group', () => {
   const onlyTelegram = notifications({ groupIds: ['telegram-1'] });
   assert.deepEqual(toNotificationsInput(onlyTelegram, [telegram, lark]).mentionMemberIds, []);
   assert.deepEqual(toNotificationsInput(notifications(), [telegram]).mentionMemberIds, []);
});

test('nothing is reminded without a group', () => {
   const input = toNotificationsInput(notifications(), []);
   assert.equal(input.remindersEnabled, false);
   assert.deepEqual(input.groupIds, []);
});

test('only active groups are reached', () => {
   const { groupIds } = notifications();
   const ids = (groups: TargetGroup[], isLarkEnabled = true) =>
      reachedGroups(groupIds, groups, isLarkEnabled).map(({ id }) => id);
   assert.deepEqual(ids([telegram, lark, group('other')]), ['telegram-1', 'lark-1']);
   assert.deepEqual(ids([group('telegram-1', { status: 'disabled' }), lark]), ['lark-1']);
   assert.deepEqual(ids([group('telegram-1', { status: 'needs_config' })]), []);
   assert.deepEqual(ids([]), []);
   assert.deepEqual(ids([telegram, lark], false), ['telegram-1']);
});

test('long lists are shortened to two items and a count', () => {
   assert.equal(summarize([]), '');
   assert.equal(summarize(['An', 'Binh']), 'An, Binh');
   assert.equal(summarize(['An', 'Binh', 'Chi']), 'An, Binh +1');
   assert.equal(summarize(['An', 'Binh', 'Chi', 'Dung', 'Em']), 'An, Binh +3');
});
