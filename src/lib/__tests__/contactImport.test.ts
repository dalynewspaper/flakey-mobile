/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { contactDateToIso, scanContacts, type RawContact } from '../contactImport';

const now = new Date(2026, 11, 14); // 14 Dec 2026

describe('contactDateToIso', () => {
  it('uses the real year when known and 1-based months', () => {
    assert.deepEqual(contactDateToIso({ year: 1990, month: 3, day: 20 }, now), { iso: '1990-03-20', yearKnown: true });
  });
  it('stores an unknown year as the current year, like the web wizard', () => {
    assert.deepEqual(contactDateToIso({ month: 7, day: 4 }, now), { iso: '2026-07-04', yearKnown: false });
  });
  it('moves an unknown-year Feb 29 to the next leap year', () => {
    assert.deepEqual(contactDateToIso({ month: 2, day: 29 }, now), { iso: '2028-02-29', yearKnown: false });
  });
  it('rejects impossible dates and nonsense years', () => {
    assert.equal(contactDateToIso({ year: 1990, month: 4, day: 31 }, now), null);
    assert.equal(contactDateToIso({ month: 13, day: 1 }, now), null);
    assert.equal(contactDateToIso({ year: 1604, month: 5, day: 2 }, now)?.yearKnown, false);
  });
});

describe('scanContacts', () => {
  const contacts: RawContact[] = [
    { id: '1', givenName: 'Sarah', familyName: 'Jenkins', birthday: { year: 1991, month: 12, day: 23 } },
    { id: '2', givenName: 'Leo', birthday: null, dates: [{ label: 'birthday', date: { month: 1, day: 23 } }] },
    { id: '3', givenName: 'Marcus', birthday: null },
    { id: '4', givenName: 'Mum', birthday: { year: 1958, month: 12, day: 16 } },
    { id: '5', givenName: 'Sarah', familyName: 'Jenkins', birthday: { month: 12, day: 23 } },
    { id: '6', fullName: 'Dr. Ada', birthday: { month: 1, day: 2 } },
    { id: '7', birthday: { month: 6, day: 1 } },
  ];

  it('finds birthdays, skips people already in Flakey, and de-duplicates', () => {
    const scan = scanContacts(contacts, [{ first_name: 'Mum', last_name: null, nickname: null }], now);
    assert.deepEqual(
      scan.candidates.map((c) => [c.firstName, c.lastName, c.birthday]),
      [
        ['Sarah', 'Jenkins', '1991-12-23'],
        ['Dr. Ada', null, '2026-01-02'],
        ['Leo', null, '2026-01-23'],
      ],
    );
    assert.equal(scan.alreadyAdded, 1);
    assert.equal(scan.withoutBirthday, 2); // Marcus has none, contact 7 has no name
  });

  it('matches existing people case-insensitively and by nickname', () => {
    const scan = scanContacts(
      [{ id: '1', givenName: 'sarah', familyName: 'JENKINS', birthday: { month: 1, day: 1 } }, { id: '2', givenName: 'Bex', birthday: { month: 2, day: 2 } }],
      [{ first_name: 'Sarah', last_name: 'Jenkins', nickname: null }, { first_name: 'Rebecca', last_name: null, nickname: 'Bex' }],
      now,
    );
    assert.equal(scan.candidates.length, 0);
    assert.equal(scan.alreadyAdded, 2);
  });
});
