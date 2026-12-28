/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAutoDates, suggestEventTypes } from '../autoDates';
import {
  atMidday,
  birthdayFor,
  EVENT_TYPE_META,
  getDaysUntil,
  isBirthYearUnknown,
  parseDateOnly,
  toDateOnly,
  upcomingAge,
  withUnknownYear,
} from '../dates';
import { getPersonDisplayName, resolveAvatarUri } from '../people';

const shift = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
};

describe('dates', () => {
  it('counts days to the next yearly occurrence', () => {
    assert.equal(getDaysUntil({ date_value: `1990-${toDateOnly(new Date()).slice(5)}`, date_type: 'recurring_annual' }), 0);
    assert.equal(getDaysUntil({ date_value: `1985-${toDateOnly(shift(1)).slice(5)}`, date_type: 'recurring_annual' }), 1);
    assert.ok(getDaysUntil({ date_value: `1985-${toDateOnly(shift(-1)).slice(5)}`, date_type: 'recurring_annual' }) >= 364);
    assert.equal(getDaysUntil({ date_value: toDateOnly(shift(-1)), date_type: 'exact_date' }), -1);
  });

  it('treats 1904 and earlier as an unknown birth year', () => {
    assert.equal(upcomingAge('1904-02-29'), null);
    assert.equal(upcomingAge('1900-09-10'), null);
    assert.equal(isBirthYearUnknown('1905-01-01'), false);
    assert.equal(withUnknownYear('2026-02-28'), '1904-02-28');
  });

  it('uses the birthday date when the profile field is empty', () => {
    assert.equal(birthdayFor({ event_type: 'birthday', date_value: '2017-12-20', person: { birthday: null } }), '2017-12-20');
    assert.equal(birthdayFor({ event_type: 'birthday', date_value: '2017-12-20', person: { birthday: '2017-12-21' } }), '2017-12-21');
    assert.equal(birthdayFor({ event_type: 'anniversary', date_value: '2010-06-01', person: { birthday: null } }), null);
  });

  it('gives real ages, including for babies born this year', () => {
    assert.ok((upcomingAge('1990-06-01') ?? 0) >= 36);
    assert.ok((upcomingAge(`${new Date().getFullYear()}-01-01`) ?? 0) >= 1);
  });

  it('puts holidays on the right Sunday', () => {
    const mothers = new Date(EVENT_TYPE_META.mothers_day.getDefaultDate()!);
    const fathers = new Date(EVENT_TYPE_META.fathers_day.getDefaultDate()!);
    assert.equal(mothers.getUTCDay(), 0);
    assert.equal(fathers.getUTCDay(), 0);
  });
});

describe('autoDates (mirrors the web wizard)', () => {
  it('adds birthday, Mother’s Day and Christmas for "Mum"', () => {
    const labels = buildAutoDates({ firstName: 'Mum', relationshipType: 'parent', birthday: '1960-03-02' }).map((d) => d.label);
    assert.deepEqual(labels, ['Birthday', "Mother's Day", 'Christmas']);
  });
  it('adds nothing for a friend without a birthday', () => {
    assert.deepEqual(buildAutoDates({ firstName: 'Sam', relationshipType: 'friend' }), []);
  });
});

describe('people', () => {
  it('prefers nickname and resolves stored avatars', () => {
    assert.equal(getPersonDisplayName({ first_name: 'Sarah', nickname: ' ' }), 'Sarah');
    assert.equal(resolveAvatarUri('custom:https://x.test/a.png'), 'https://x.test/a.png');
    assert.match(resolveAvatarUri('lorelei-Amelia') ?? '', /lorelei-neutral\/png\?seed=Amelia/);
    assert.equal(resolveAvatarUri('coral'), null);
  });
});

describe('suggestEventTypes', () => {
  it('fits the relationship and skips what they already have', () => {
    assert.deepEqual(suggestEventTypes({ firstName: 'Alex', relationshipType: 'partner' }, ['birthday']).suggested, [
      'anniversary',
      'valentines',
      'christmas',
    ]);
    assert.deepEqual(suggestEventTypes({ firstName: 'Mam', relationshipType: 'parent' }).suggested, [
      'birthday',
      'mothers_day',
      'christmas',
    ]);
    assert.deepEqual(suggestEventTypes({ firstName: 'Da', relationshipType: 'parent' }).suggested, [
      'birthday',
      'fathers_day',
      'christmas',
    ]);
    assert.deepEqual(suggestEventTypes({ firstName: 'Pat', relationshipType: 'parent' }).suggested, [
      'birthday',
      'mothers_day',
      'fathers_day',
      'christmas',
    ]);
    assert.deepEqual(suggestEventTypes({ firstName: 'Rory', relationshipType: 'friend' }, ['birthday']).suggested, ['custom']);
  });
  it('offers Christmas for family without adding it for them', () => {
    const { suggested } = suggestEventTypes({ firstName: 'Nana', relationshipType: 'family' });
    assert.deepEqual(suggested, ['birthday', 'christmas', 'custom']);
    assert.deepEqual(buildAutoDates({ firstName: 'Nana', relationshipType: 'family', birthday: null }), []);
  });

  it('keeps everything else under More', () => {
    const { suggested, others } = suggestEventTypes({ firstName: 'Rory', relationshipType: 'colleague' });
    assert.deepEqual(suggested, ['birthday', 'custom']);
    assert.ok(others.includes('valentines') && others.includes('anniversary'));
    assert.equal(suggested.length + others.length, 7);
  });
});

/**
 * On the phone, Hermes places a date using today's UTC offset, then iOS reads it back
 * with the offset of that year. This repeats both steps for a stored birthday.
 */
function dayShownOnPhone(date: Date, timeZone: string, modernOffsetHours: number): string {
  const instant = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()) - modernOffsetHours * 3_600_000;
  return new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'long' }).format(instant);
}

describe('old dates on the phone', () => {
  const zones: [string, number][] = [
    ['Asia/Bangkok', 7],
    ['Asia/Ho_Chi_Minh', 7],
    ['Asia/Singapore', 8],
    ['Asia/Kolkata', 5.5],
    ['Europe/Berlin', 1],
    ['Europe/Madrid', 1],
    ['Europe/Dublin', 0],
    ['America/New_York', -5],
    ['Pacific/Auckland', 12],
  ];
  it('shows a birthday with no year on the right day in every time zone', () => {
    for (const [zone, offset] of zones) {
      assert.equal(dayShownOnPhone(atMidday(parseDateOnly('1904-08-09')), zone, offset), '9 August', zone);
    }
  });
  it('would show the day before in Bangkok at midnight, which is the bug this guards against', () => {
    assert.equal(dayShownOnPhone(parseDateOnly('1904-08-09'), 'Asia/Bangkok', 7), '8 August');
  });
  it('keeps the calendar day when a picked date is saved', () => {
    assert.equal(toDateOnly(atMidday(parseDateOnly('1904-08-09'))), '1904-08-09');
  });
});
