/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { askBirthdayMessage, birthdayRequestLink, draftMessage } from '../messages';

describe('draftMessage', () => {
  it('wishes happy birthday on the day, the same way each time', () => {
    const a = draftMessage({ name: 'Sarah', eventType: 'birthday', eventTitle: "Sarah's Birthday", daysUntil: 0 });
    const b = draftMessage({ name: 'Sarah', eventType: 'birthday', eventTitle: "Sarah's Birthday", daysUntil: 0 });
    assert.match(a, /^Happy birthday,? Sarah!/);
    assert.equal(a, b);
  });

  it('calls out round-number milestones', () => {
    const m = draftMessage({ name: 'Leo', eventType: 'birthday', eventTitle: "Leo's Birthday", daysUntil: 0, turning: 40 });
    assert.match(m, /40! What a milestone\.$/);
    const n = draftMessage({ name: 'Leo', eventType: 'birthday', eventTitle: "Leo's Birthday", daysUntil: 0, turning: 41 });
    assert.doesNotMatch(n, /milestone/);
  });

  it('adapts to tomorrow and to other occasions', () => {
    assert.match(draftMessage({ name: 'Mum', eventType: 'birthday', eventTitle: '', daysUntil: 1 }), /tomorrow/);
    assert.equal(draftMessage({ name: 'Mum', eventType: 'mothers_day', eventTitle: '', daysUntil: 0 }), "Happy Mother's Day, Mum! Thinking of you today.");
    assert.equal(draftMessage({ name: 'Alex', eventType: 'anniversary', eventTitle: '', daysUntil: 2 }), 'Happy early anniversary, Alex! ❤️');
    assert.match(draftMessage({ name: 'Jo', eventType: 'custom', eventTitle: 'Moving day', daysUntil: 0 }), /Moving day/);
  });
});

describe('birthday request link', () => {
  it('matches the web app route and encodes name and token', () => {
    const link = birthdayRequestLink('Zoë B', 'ab+c/d=');
    assert.equal(link, 'https://flakey.app/birthday-request/Zo%C3%AB%20B?t=ab%2Bc%2Fd%3D');
    assert.match(askBirthdayMessage('Zoë', link), /Zoë 👋[\s\S]*https:\/\/flakey\.app/);
  });
});
