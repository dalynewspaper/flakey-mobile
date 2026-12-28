/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { connectedTo, linkFor, viaFor, type ConnectedPerson, type Connection } from '../connections';
import { draftMessageVia } from '../messages';
import { planReminders, type ReminderEvent } from '../reminderPlan';

const person = (id: string, over: Partial<ConnectedPerson> = {}): ConnectedPerson => ({
  id,
  first_name: id,
  phone: null,
  listed: true,
  ...over,
});
const link = (l: ReturnType<typeof linkFor>): Connection => ({
  id: `${l.person_id}-${l.related_person_id}`,
  user_id: 'u',
  created_at: '',
  ...l,
});

const orla = person('Orla', { phone: '+353870000001' });
const finn = person('Finn');
const tom = person('Tom');
const conor = person('Conor', { phone: '+353870000002' });
const leo = person('Leo', { listed: false });
const sam = person('Sam', { listed: false });
const people = [tom, orla, finn, conor, leo, sam];

describe('connections', () => {
  it('reads the same link from both sides', () => {
    // Added from Orla's page as "Son", or from Finn's page as "Parent": the same row.
    const a = linkFor('Orla', 'Finn', 'son');
    assert.deepEqual(a, linkFor('Finn', 'Orla', 'parent', 'son'));
    assert.equal(connectedTo('Orla', [link(a)], people)[0].role, 'son');
    assert.equal(connectedTo('Finn', [link(a)], people)[0].role, 'parent');
  });

  it('says "child" unless told son or daughter', () => {
    assert.equal(viaFor('Finn', [link(linkFor('Orla', 'Finn', 'child'))], people)?.label, "Orla's child");
  });

  it('names both parents and messages the one with a number', () => {
    const links = [link(linkFor('Tom', 'Finn', 'son')), link(linkFor('Orla', 'Finn', 'son'))];
    const via = viaFor('Finn', links, people);
    assert.equal(via?.label, "Tom and Orla's son");
    assert.equal(via?.contact?.id, 'Orla');
  });

  it('messages a child directly once they have their own number', () => {
    const own = people.map((p) => (p.id === 'Finn' ? { ...p, phone: '+353870000009' } : p));
    const via = viaFor('Finn', [link(linkFor('Orla', 'Finn', 'son'))], own);
    assert.equal(via?.label, "Orla's son");
    assert.equal(via?.contact, null);
  });

  it('introduces a partner only when they are not in People', () => {
    assert.equal(viaFor('Sam', [link(linkFor('Conor', 'Sam', 'partner'))], people)?.label, "Conor's partner");
    assert.equal(viaFor('Conor', [link(linkFor('Conor', 'Sam', 'partner'))], people), null);
    assert.equal(viaFor('Tom', [link(linkFor('Orla', 'Tom', 'partner'))], people), null);
  });

  it('never sends a note about a parent to their child', () => {
    const hidden = people.map((p) => (p.id === 'Tom' ? { ...p, listed: false } : p));
    const via = viaFor('Tom', [link(linkFor('Finn', 'Tom', 'parent', 'son'))], hidden);
    assert.deepEqual(via, { label: "Finn's parent", contact: null });
  });

  it('is null for parents, strangers and links to people who are gone', () => {
    const links = [link(linkFor('Orla', 'Finn', 'son'))];
    assert.equal(viaFor('Orla', links, people), null);
    assert.equal(viaFor('Conor', links, people), null);
    assert.equal(viaFor('Finn', links, [finn]), null);
  });
});

describe('reminders and drafts through a parent', () => {
  const event: ReminderEvent = {
    id: 'e',
    title: "Finn's Birthday",
    date_value: '2017-12-20',
    date_type: 'recurring_annual',
    event_type: 'birthday',
    personName: 'Finn',
    relationship: 'family',
    birthday: '2017-12-20',
    via: { label: "Orla's son", contact: { name: 'Orla' } },
  };
  const now = new Date(2026, 11, 1);

  it('says who they are and how old they turn', () => {
    const plan = planReminders([event], now);
    assert.deepEqual(
      plan.slice(0, 3).map((p) => [p.title, p.body]),
      [
        ["⏰ Orla's son Finn turns 9 tomorrow", 'Still time for something thoughtful for Finn.'],
        ["🎂 Orla's son Finn turns 9 today", 'A quick message to Orla goes a long way.'],
        ["⏰ Orla's son Finn turns 10 tomorrow", 'Still time for something thoughtful for Finn.'],
      ],
    );
  });

  it('leaves the age out when the year is unknown, and other dates as they were', () => {
    assert.equal(planReminders([{ ...event, birthday: '1904-12-20' }], now)[0].title, "⏰ Orla's son Finn has a birthday tomorrow");
    const custom = planReminders([{ ...event, event_type: 'custom', title: 'First day of school' }], now)[0];
    assert.equal(custom.title, '⏰ Tomorrow: First day of school for Finn');
  });

  it('writes to the parent about the child', () => {
    const base = { to: 'Orla', name: 'Finn', eventType: 'birthday' as const, eventTitle: '', turning: 9 };
    assert.equal(draftMessageVia({ ...base, daysUntil: 0 }), 'Happy birthday to Finn, 9 today! 🎉 Hope you all have a lovely day.');
    assert.equal(draftMessageVia({ ...base, daysUntil: 1 }), 'Hi Orla! Finn turns 9 tomorrow. Any plans?');
    assert.equal(draftMessageVia({ ...base, turning: null, daysUntil: 3 }), "Hi Orla! Finn's birthday is in 3 days. Any plans?");
  });
});
