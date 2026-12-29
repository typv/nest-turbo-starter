import assert from 'node:assert/strict';
import test from 'node:test';
import { reminderTimeProblem, timeZoneOptions } from './target-reminders';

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
