/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { toDateOnly } from '../dates';
import {
  DIGEST_HOUR,
  laterTime,
  planReminders,
  planWeeklyDigests,
  reminderTitle,
  REMINDER_HOUR,
  tierFor,
  type ReminderEvent,
} from '../reminderPlan';

const at = (y: number, m: number, d: number, h = 8) => new Date(y, m - 1, d, h, 0, 0);
const event = (over: Partial<ReminderEvent> = {}): ReminderEvent => ({
  id: 'e1',
  title: "Sam's Birthday",
  date_value: '1990-03-20',
  date_type: 'recurring_annual',
  personName: 'Sam',
  personId: 'p1',
  relationship: 'parent',
  ...over,
});

describe('planReminders', () => {
  it('carries the person so a tap can open their page', () => {
    const [first] = planReminders([event()], at(2026, 1, 1));
    assert.equal(first.personId, 'p1');
    assert.equal(planReminders([event({ personId: null, personName: null })], at(2026, 1, 1))[0].personId, null);
  });

  it('plans 30, 10, 3, 1 and 0 days before at 9am local', () => {
    const plan = planReminders([event()], at(2026, 1, 1)).filter((p) => p.fireAt.getFullYear() === 2026);
    assert.deepEqual(
      plan.map((p) => [toDateOnly(p.fireAt), p.fireAt.getHours(), p.daysBefore]),
      [
        ['2026-02-18', REMINDER_HOUR, 30],
        ['2026-03-10', REMINDER_HOUR, 10],
        ['2026-03-17', REMINDER_HOUR, 3],
        ['2026-03-19', REMINDER_HOUR, 1],
        ['2026-03-20', REMINDER_HOUR, 0],
      ],
    );
  });

  it('skips reminders already in the past and fires the same day before 9am', () => {
    const plan = planReminders([event()], at(2026, 3, 19, 8)).filter((p) => p.fireAt.getFullYear() === 2026);
    assert.deepEqual(
      plan.map((p) => p.daysBefore),
      [1, 0],
    );
  });

  it('rolls yearly dates into next year once this year has passed', () => {
    const plan = planReminders([event()], at(2026, 3, 21));
    assert.ok(plan.length > 0);
    assert.ok(plan.every((p) => p.fireAt.getFullYear() >= 2027));
    assert.equal(toDateOnly(plan[0].fireAt), '2027-02-18');
  });

  it('plans one-off dates once and never for past ones', () => {
    assert.equal(planReminders([event({ date_type: 'exact_date', date_value: '2026-06-01' })], at(2026, 1, 1)).length, 5);
    assert.equal(planReminders([event({ date_type: 'exact_date', date_value: '2025-06-01' })], at(2026, 1, 1)).length, 0);
  });

  it('ignores undated events, sorts soonest first and respects the cap', () => {
    const events = Array.from({ length: 30 }, (_, i) =>
      event({ id: `e${i}`, date_value: `2000-${String((i % 12) + 1).padStart(2, '0')}-15` }),
    );
    events.push(event({ id: 'none', date_value: null }));
    const plan = planReminders(events, at(2026, 1, 1), 60);
    assert.equal(plan.length, 60);
    for (let i = 1; i < plan.length; i++) assert.ok(plan[i - 1].fireAt <= plan[i].fireAt);
    assert.ok(!plan.some((p) => p.eventId === 'none'));
    assert.equal(new Set(plan.map((p) => p.id)).size, plan.length, 'ids are unique');
  });
});

describe('reminderTitle', () => {
  it('matches the server wording and avoids repeating the name', () => {
    assert.equal(reminderTitle(0, "Sam's Birthday", 'Sam'), "🎉 Today: Sam's Birthday");
    assert.equal(reminderTitle(0, "Sam's Birthday", 'Sam', 'birthday'), "🎂 Today: Sam's Birthday");
    assert.equal(reminderTitle(0, 'Christmas with Mam', 'Mam', 'christmas'), '🎄 Today: Christmas with Mam');
    assert.equal(reminderTitle(1, 'Anniversary', 'Alex'), '⏰ Tomorrow: Anniversary for Alex');
    assert.equal(reminderTitle(10, 'Christmas', null), 'Christmas is in 10 days');
  });
});

describe('laterTime', () => {
  it('moves a morning reminder to 7pm and an evening one two hours on', () => {
    assert.deepEqual(laterTime(new Date(2026, 11, 15, 9, 0)), new Date(2026, 11, 15, 19, 0));
    assert.deepEqual(laterTime(new Date(2026, 11, 15, 18, 45)), new Date(2026, 11, 15, 20, 45));
  });
});

describe('planReminders data for notification actions', () => {
  it('carries person, occasion and title so Message can draft a note', () => {
    const [first] = planReminders([event({ event_type: 'birthday' })], at(2026, 1, 1));
    assert.equal(first.personName, 'Sam');
    assert.equal(first.eventType, 'birthday');
    assert.equal(first.eventTitle, "Sam's Birthday");
  });
});

describe('reminder cadence', () => {
  it('gives the inner circle five reminders and everyone else two', () => {
    const close = planReminders([event({ relationship: 'partner' })], at(2026, 1, 1)).filter((p) => p.fireAt.getFullYear() === 2026);
    const friend = planReminders([event({ relationship: 'friend' })], at(2026, 1, 1)).filter((p) => p.fireAt.getFullYear() === 2026);
    const noOne = planReminders([event({ relationship: null, personName: null })], at(2026, 1, 1)).filter(
      (p) => p.fireAt.getFullYear() === 2026,
    );
    assert.deepEqual(
      close.map((p) => p.daysBefore),
      [30, 10, 3, 1, 0],
    );
    assert.deepEqual(
      friend.map((p) => p.daysBefore),
      [1, 0],
    );
    assert.deepEqual(
      noOne.map((p) => p.daysBefore),
      [1, 0],
    );
  });
  it('classifies relationships', () => {
    assert.equal(tierFor('child'), 'close');
    assert.equal(tierFor('colleague'), 'standard');
    assert.equal(tierFor('family'), 'standard');
    assert.equal(tierFor(undefined), 'standard');
  });
});

describe('weekly digest', () => {
  // Sun 6 Dec 2026 is a Sunday; the week ahead is Mon 7 to Sun 13 Dec.
  const events: ReminderEvent[] = [
    event({ id: 'a', personName: 'Sarah', title: "Sarah's Birthday", date_value: '1991-12-09' }),
    event({ id: 'b', personName: 'Leo', title: "Leo's Birthday", date_value: '1988-12-11' }),
    event({ id: 'c', personName: null, title: 'Move to Lisbon', date_value: '2026-12-13', date_type: 'exact_date' }),
    event({ id: 'd', personName: 'Ana', title: "Ana's Birthday", date_value: '1990-12-07' }),
    event({ id: 'e', personName: 'Kim', title: "Kim's Birthday", date_value: '1990-12-25' }),
  ];

  it('summarises the coming Monday to Sunday at 6pm on Sunday', () => {
    const [first] = planWeeklyDigests(events, new Date(2026, 11, 6, 9, 0));
    assert.deepEqual(first.fireAt, new Date(2026, 11, 6, DIGEST_HOUR, 0));
    assert.equal(first.title, '4 dates this week');
    assert.equal(first.body, 'Ana (Mon), Sarah (Wed), Leo (Fri) and 1 more.');
  });

  it('skips empty weeks and Sundays already past 6pm', () => {
    const digests = planWeeklyDigests(events, new Date(2026, 11, 6, 20, 0));
    // Next Sunday is 13 Dec; its week (14-20 Dec) is empty, so the first digest is 20 Dec for Kim on the 25th.
    assert.deepEqual(digests[0].fireAt, new Date(2026, 11, 20, DIGEST_HOUR, 0));
    assert.equal(digests[0].title, 'One date this week');
    assert.equal(digests[0].body, 'Kim (Fri).');
  });

  it('lists two dates with "and"', () => {
    const [d] = planWeeklyDigests(events.slice(0, 2), new Date(2026, 11, 6, 9, 0));
    assert.equal(d.body, 'Sarah (Wed) and Leo (Fri).');
  });
});
