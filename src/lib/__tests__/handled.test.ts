/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { handledKey, isHandled, pruneHandled, snoozeUntil } from '../handled';
import { planReminders, REMINDER_HOUR, type ReminderEvent } from '../reminderPlan';

const at = (y: number, m: number, d: number, h = 8) => new Date(y, m - 1, d, h, 0, 0);
const event = (over: Partial<ReminderEvent> = {}): ReminderEvent => ({
  id: 'e1',
  title: "Sam's Birthday",
  date_value: '1990-03-20',
  date_type: 'recurring_annual',
  personName: 'Sam',
  personId: 'p1',
  relationship: 'friend',
  ...over,
});
const thisYear = <T extends { fireAt: Date }>(plan: T[]) => plan.filter((p) => p.fireAt.getFullYear() === 2026);

describe('handled dates', () => {
  it('keys by occurrence day', () => {
    assert.equal(handledKey('e1', at(2026, 3, 20)), 'e1@2026-03-20');
    assert.equal(handledKey('e1', '2026-03-20T00:00:00Z'), 'e1@2026-03-20');
  });
  it('hides done dates and snoozes until their day comes', () => {
    assert.equal(isHandled(undefined, at(2026, 3, 1)), false);
    assert.equal(isHandled({ done: true }, at(2026, 3, 1)), true);
    assert.equal(isHandled({ until: '2026-03-02' }, at(2026, 3, 1, 23)), true);
    assert.equal(isHandled({ until: '2026-03-02' }, at(2026, 3, 2, 0)), false);
  });
  it('snoozes to tomorrow, but not past the day itself', () => {
    assert.equal(snoozeUntil(at(2026, 3, 20), at(2026, 3, 10)), '2026-03-11');
    assert.equal(snoozeUntil(at(2026, 3, 20), at(2026, 3, 19)), '2026-03-20');
    assert.equal(snoozeUntil(at(2026, 3, 20), at(2026, 3, 20)), null);
  });
  it('prunes passed occurrences and spent snoozes', () => {
    const map = {
      'e1@2026-03-01': { done: true as const },
      'e2@2026-03-20': { until: '2026-03-05' },
      'e3@2026-03-20': { until: '2026-03-12' },
    };
    assert.deepEqual(Object.keys(pruneHandled(map, at(2026, 3, 10))), ['e3@2026-03-20']);
  });
});

describe('planReminders with handled dates', () => {
  it('drops every reminder for a date marked done, but keeps next year', () => {
    const plan = planReminders([event({ handled: { 'e1@2026-03-20': { done: true } } })], at(2026, 3, 1));
    assert.equal(thisYear(plan).length, 0);
    assert.ok(plan.some((p) => p.fireAt.getFullYear() === 2027));
  });
  it('moves reminders to the snooze day', () => {
    const before = thisYear(planReminders([event()], at(2026, 3, 1))).map((p) => p.daysBefore);
    assert.deepEqual(before, [1, 0]);
    // Snoozed on the 12th until the 13th: a reminder on the 13th, then the usual ones.
    const plan = thisYear(planReminders([event({ handled: { 'e1@2026-03-20': { until: '2026-03-13' } } })], at(2026, 3, 12)));
    assert.deepEqual(
      plan.map((p) => p.daysBefore),
      [7, 1, 0],
    );
    const snoozedLater = thisYear(planReminders([event({ handled: { 'e1@2026-03-20': { until: '2026-03-15' } } })], at(2026, 3, 14)));
    assert.deepEqual(
      snoozedLater.map((p) => p.daysBefore),
      [5, 1, 0],
    );
    assert.equal(snoozedLater[0].fireAt.getTime(), at(2026, 3, 15, REMINDER_HOUR).getTime());
  });
});
