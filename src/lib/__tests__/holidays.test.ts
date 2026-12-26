/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getNextOccurrence, toDateOnly } from '../dates';
import { asHolidayCountry, movingHolidayDate } from '../holidays';
import { planReminders, planWeeklyDigests, type ReminderEvent } from '../reminderPlan';
import { widgetPropsFor } from '../widgetData';

const mothers = (y: number, c: string | null) => toDateOnly(movingHolidayDate('mothers_day', y, c));
const fathers = (y: number, c: string | null) => toDateOnly(movingHolidayDate('fathers_day', y, c));

describe('moving holidays', () => {
  it('matches the published dates', () => {
    assert.deepEqual(
      [2024, 2025, 2026, 2027].map((y) => mothers(y, 'IE')),
      ['2024-03-10', '2025-03-30', '2026-03-15', '2027-03-07'],
    );
    assert.equal(mothers(2027, 'GB'), '2027-03-07');
    assert.deepEqual(
      [2025, 2026, 2027].map((y) => mothers(y, 'US')),
      ['2025-05-11', '2026-05-10', '2027-05-09'],
    );
    assert.deepEqual(
      [2025, 2026, 2027].map((y) => fathers(y, 'IE')),
      ['2025-06-15', '2026-06-21', '2027-06-20'],
    );
    assert.deepEqual(
      [2024, 2025, 2026].map((y) => fathers(y, 'DE')),
      ['2024-05-09', '2025-05-29', '2026-05-14'],
    );
    // 2023 is a year when France moves it for Pentecost.
    assert.deepEqual(
      [2023, 2024, 2025].map((y) => mothers(y, 'FR')),
      ['2023-06-04', '2024-05-26', '2025-05-25'],
    );
    assert.equal(mothers(2025, 'SE'), '2025-05-25');
    assert.equal(mothers(2025, 'NO'), '2025-02-09');
    assert.equal(mothers(2025, 'ES'), '2025-05-04');
    assert.equal(fathers(2025, 'ES'), '2025-03-19');
    assert.equal(fathers(2025, 'AU'), '2025-09-07');
    assert.equal(fathers(2025, 'BR'), '2025-08-10');
  });
  it('accepts only countries it knows, and falls back to the US', () => {
    assert.equal(asHolidayCountry('ie'), 'IE');
    assert.equal(asHolidayCountry('toString'), null);
    assert.equal(asHolidayCountry(null), null);
    assert.equal(mothers(2027, null), '2027-05-09');
  });
});

const mam = (country: string | null, over: Partial<ReminderEvent> = {}): ReminderEvent => ({
  id: 'm',
  title: "Mother's Day for Mam",
  date_value: '2026-05-10',
  date_type: 'recurring_annual',
  event_type: 'mothers_day',
  personName: 'Mam',
  personId: 'p',
  relationship: 'parent',
  country,
  ...over,
});
const onDay = (events: ReminderEvent[], now: Date) =>
  planReminders(events, now)
    .filter((p) => p.daysBefore === 0)
    .map((p) => toDateOnly(p.fireAt));

describe('moving holidays everywhere they show', () => {
  it('ignores the stored day and follows the country', () => {
    const now = new Date(2026, 11, 26);
    assert.equal(toDateOnly(getNextOccurrence(mam('IE'), now)), '2027-03-07');
    assert.equal(toDateOnly(getNextOccurrence(mam('US'), now)), '2027-05-09');
  });
  it('rolls to next year only once this year has passed', () => {
    assert.equal(toDateOnly(getNextOccurrence(mam('IE'), new Date(2027, 2, 7, 22))), '2027-03-07');
    assert.equal(toDateOnly(getNextOccurrence(mam('IE'), new Date(2027, 2, 8))), '2028-03-26');
  });
  it('plans both this year and next on the right days', () => {
    assert.deepEqual(onDay([mam('IE')], new Date(2026, 11, 26)), ['2027-03-07', '2028-03-26']);
  });
  it('honours done on the moving date', () => {
    const e = mam('IE', { handled: { 'm@2027-03-07': { done: true } } });
    assert.deepEqual(onDay([e], new Date(2026, 11, 26)), ['2028-03-26']);
  });
  it('is right in the digest and the widget', () => {
    assert.equal(planWeeklyDigests([mam('IE')], new Date(2027, 1, 28, 9))[0].body, "Mother's Day (Sun).");
    const { items } = widgetPropsFor([{ ...mam('IE'), event_type: 'mothers_day' }], new Date(2027, 2, 6));
    assert.deepEqual([items[0].day, items[0].month, items[0].when], ['7', 'MAR', 'Tomorrow']);
  });
  it('leaves one-off dates and everything else alone', () => {
    const now = new Date(2026, 0, 1);
    assert.equal(toDateOnly(getNextOccurrence(mam('IE', { date_type: 'exact_date' }), now)), '2026-05-10');
    assert.equal(toDateOnly(getNextOccurrence(mam('IE', { event_type: 'birthday' }), now)), '2026-05-10');
  });
});
