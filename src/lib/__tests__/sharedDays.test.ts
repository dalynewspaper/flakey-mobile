/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { planReminders, planWeeklyDigests, type ReminderEvent } from '../reminderPlan';
import { groupSharedDays, joinNames } from '../sharedDays';
import { widgetPropsFor } from '../widgetData';

const xmas = (id: string, personName: string, over: Partial<ReminderEvent> = {}): ReminderEvent => ({
  id,
  title: `Christmas with ${personName}`,
  date_value: '2026-12-25',
  date_type: 'recurring_annual',
  event_type: 'christmas',
  personName,
  personId: `p-${id}`,
  relationship: 'parent',
  ...over,
});
const family = [xmas('a', 'Mam'), xmas('b', 'Dad'), xmas('c', 'Naomi', { relationship: 'sibling' })];
const on = (plan: { fireAt: Date }[], m: number, d: number) =>
  plan.filter((p) => p.fireAt.getFullYear() === 2026 && p.fireAt.getMonth() === m - 1 && p.fireAt.getDate() === d);

describe('joinNames', () => {
  it('reads naturally', () => {
    assert.equal(joinNames([]), '');
    assert.equal(joinNames(['Mam']), 'Mam');
    assert.equal(joinNames(['Mam', 'Dad', 'Naomi']), 'Mam, Dad and Naomi');
    assert.equal(joinNames(['Mam', 'Dad', 'Naomi', 'Susi', 'Anto']), 'Mam, Dad, Naomi and 2 more');
  });
});

describe('groupSharedDays', () => {
  it('folds one shared day together in place and leaves birthdays alone', () => {
    const e = (id: string, event_type: 'christmas' | 'birthday', daysUntil: number) => ({ id, event_type, daysUntil });
    const groups = groupSharedDays([
      e('1', 'birthday', 2),
      e('2', 'christmas', 3),
      e('3', 'birthday', 3),
      e('4', 'christmas', 3),
      e('5', 'birthday', 3),
    ]);
    assert.deepEqual(
      groups.map((g) => g.events.map((x) => x.id)),
      [['1'], ['2', '4'], ['3'], ['5']],
    );
  });
});

describe('shared days in reminders', () => {
  it('sends one Christmas reminder naming everyone', () => {
    const day = on(planReminders(family, new Date(2026, 11, 20)), 12, 25) as ReturnType<typeof planReminders>;
    assert.equal(day.length, 1);
    assert.equal(day[0].title, '🎄 Today: Christmas');
    assert.equal(day[0].body, 'Say hello to Mam, Dad and Naomi.');
    assert.equal(day[0].shared, true);
    assert.equal(day[0].personId, null);
  });
  it('names only the people due that day, and leaves out anyone marked done', () => {
    const events = [...family, xmas('d', 'Sam', { relationship: 'friend' })];
    const plan = planReminders(events, new Date(2026, 11, 20));
    assert.match((on(plan, 12, 22)[0] as (typeof plan)[number]).body, /Mam, Dad and Naomi/);
    assert.match((on(plan, 12, 25)[0] as (typeof plan)[number]).body, /and 1 more/);
    const done = { 'a@2026-12-25': { done: true as const } };
    const left = planReminders(
      family.map((e) => ({ ...e, handled: done })),
      new Date(2026, 11, 20),
    );
    assert.equal((on(left, 12, 25)[0] as (typeof left)[number]).body, 'Say hello to Dad and Naomi.');
  });
  it('keeps a single Christmas personal, and never merges two birthdays', () => {
    const one = on(planReminders([family[0]], new Date(2026, 11, 20)), 12, 25) as ReturnType<typeof planReminders>;
    assert.equal(one[0].title, '🎄 Today: Christmas with Mam');
    assert.equal(one[0].personId, 'p-a');
    const twins = family.slice(0, 2).map((e) => ({ ...e, event_type: 'birthday' as const }));
    assert.equal(on(planReminders(twins, new Date(2026, 11, 20)), 12, 25).length, 2);
  });
  it('gives merged reminders unique ids across years', () => {
    const plan = planReminders(family, new Date(2026, 0, 1));
    assert.equal(new Set(plan.map((p) => p.id)).size, plan.length);
  });
  it('counts Christmas once in the weekly digest', () => {
    const [digest] = planWeeklyDigests(family, new Date(2026, 11, 20, 9));
    assert.equal(digest.title, 'One date this week');
    assert.equal(digest.body, 'Christmas (Fri).');
  });
});

describe('shared days in widgets', () => {
  it('shows one row with the names', () => {
    const { items } = widgetPropsFor(
      family.map((e) => ({ ...e, event_type: 'christmas' as const })),
      new Date(2026, 11, 24),
    );
    assert.equal(items.length, 1);
    assert.equal(items[0].name, 'Christmas');
    assert.equal(items[0].label, 'Dad, Mam and 1 more');
  });
});
