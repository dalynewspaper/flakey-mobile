/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  contactDateToIso,
  contactToPrefill,
  pickedContactToRaw,
  matchContactsByName,
  scanContacts,
  type RawContact,
} from '../contactImport';

const now = new Date(2026, 11, 14); // 14 Dec 2026

describe('contactDateToIso', () => {
  it('uses the real year when known and 1-based months', () => {
    assert.deepEqual(contactDateToIso({ year: 1990, month: 3, day: 20 }, now), { iso: '1990-03-20', yearKnown: true });
  });
  it('stores an unknown year as 1904, shared with the web app', () => {
    assert.deepEqual(contactDateToIso({ month: 7, day: 4 }, now), { iso: '1904-07-04', yearKnown: false });
  });
  it('keeps an unknown-year Feb 29 (1904 is a leap year)', () => {
    assert.deepEqual(contactDateToIso({ month: 2, day: 29 }, now), { iso: '1904-02-29', yearKnown: false });
  });
  it('rejects impossible dates and nonsense years', () => {
    assert.equal(contactDateToIso({ year: 1990, month: 4, day: 31 }, now), null);
    assert.equal(contactDateToIso({ month: 13, day: 1 }, now), null);
    assert.equal(contactDateToIso({ year: 1604, month: 5, day: 2 }, now)?.yearKnown, false);
  });
});

describe('scanContacts', () => {
  const contacts: RawContact[] = [
    {
      id: '1',
      givenName: 'Sarah',
      familyName: 'Jenkins',
      birthday: { year: 1991, month: 12, day: 23 },
      phones: [{ label: 'mobile', number: '+353 87 111 2222' }],
    },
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
        ['Dr. Ada', null, '1904-01-02'],
        ['Leo', null, '1904-01-23'],
      ],
    );
    assert.equal(scan.alreadyAdded, 1);
    assert.equal(scan.withoutBirthday, 2); // Marcus has none, contact 7 has no name
    assert.equal(scan.candidates[0].phone, '+353871112222');
    assert.equal(scan.candidates[1].phone, null);
  });

  it('matches existing people case-insensitively and by nickname', () => {
    const scan = scanContacts(
      [
        { id: '1', givenName: 'sarah', familyName: 'JENKINS', birthday: { month: 1, day: 1 } },
        { id: '2', givenName: 'Bex', birthday: { month: 2, day: 2 } },
      ],
      [
        { first_name: 'Sarah', last_name: 'Jenkins', nickname: null },
        { first_name: 'Rebecca', last_name: null, nickname: 'Bex' },
      ],
      now,
    );
    assert.equal(scan.candidates.length, 0);
    assert.equal(scan.alreadyAdded, 2);
  });
});

describe('contactToPrefill and matchContactsByName', () => {
  const rory: RawContact = {
    id: 'r',
    givenName: 'Rory',
    familyName: 'Byrne',
    birthday: { month: 3, day: 9 },
    phones: [{ label: 'mobile', number: '+353 86 555 0101' }],
  };
  it('fills name, birthday and mobile from a contact', () => {
    assert.deepEqual(contactToPrefill(rory, now), {
      firstName: 'Rory',
      lastName: 'Byrne',
      birthday: '1904-03-09',
      yearKnown: false,
      phone: '+353865550101',
    });
    assert.equal(contactToPrefill({ id: 'x' }, now), null);
  });
  it('finds contacts as you type, best-filled first', () => {
    const plain: RawContact = { id: 'p', givenName: 'Rorie' };
    assert.deepEqual(
      matchContactsByName([plain, rory, { id: 'z', givenName: 'Zoe' }], 'ror').map((c) => c.id),
      ['r', 'p'],
    );
    assert.deepEqual(
      matchContactsByName([rory], 'rory byr').map((c) => c.id),
      ['r'],
    );
    assert.deepEqual(matchContactsByName([rory], 'r'), []);
  });
});

describe('pickedContactToRaw', () => {
  it('reads a contact from the system picker, months counted from 0', () => {
    const raw = pickedContactToRaw({
      id: 'x',
      name: 'Susi Bauer',
      firstName: 'Susi',
      lastName: 'Bauer',
      birthday: { day: 24, month: 8 },
      phoneNumbers: [{ label: 'mobile', number: '+49 151 2345 6789' }],
    });
    assert.deepEqual(contactToPrefill(raw, now), {
      firstName: 'Susi',
      lastName: 'Bauer',
      birthday: '1904-09-24',
      yearKnown: false,
      phone: '+4915123456789',
    });
  });
});
