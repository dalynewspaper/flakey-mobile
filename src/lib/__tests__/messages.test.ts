/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { askBirthdayMessage, birthdayRequestLink, checkInMessage, composeOptions, draftMessage, whatsappAppUrl } from '../messages';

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
    assert.equal(
      draftMessage({ name: 'Sam', eventType: 'birthday', eventTitle: '', daysUntil: 1 }),
      'Hi Sam! Your birthday is tomorrow. Any plans?',
    );
    assert.equal(
      draftMessage({ name: 'Sam', eventType: 'birthday', eventTitle: '', daysUntil: 5 }),
      'Hi Sam! Your birthday is in 5 days. Any plans?',
    );
    assert.equal(
      draftMessage({ name: 'Mum', eventType: 'mothers_day', eventTitle: '', daysUntil: 0 }),
      "Happy Mother's Day, Mum! Thank you for everything.",
    );
    assert.equal(draftMessage({ name: 'Alex', eventType: 'christmas', eventTitle: '', daysUntil: 3 }), checkInMessage('Alex'));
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

describe('checkInMessage and WhatsApp link', () => {
  it('checks in when there is no occasion', () => {
    assert.equal(checkInMessage('Sam'), 'Hi Sam, thinking of you. How are you doing?');
  });
  it('opens the WhatsApp app with encoded text', () => {
    assert.equal(whatsappAppUrl("Hi Sam & co, it's 5?"), "whatsapp://send?text=Hi%20Sam%20%26%20co%2C%20it's%205%3F");
  });
});

describe('composeOptions', () => {
  const template = 'Happy birthday, Sarah!';
  it('puts personalised drafts first and always keeps the template', () => {
    assert.deepEqual(composeOptions(['  "Happy birthday Sarah! Hope the marathon training is going well."  ', 'Another one'], template), [
      'Happy birthday Sarah! Hope the marathon training is going well.',
      'Another one',
      template,
    ]);
  });
  it('falls back to the template alone, and drops duplicates and junk', () => {
    assert.deepEqual(composeOptions(null, template), [template]);
    assert.deepEqual(composeOptions(['', 'happy birthday, sarah!', 'x'.repeat(700)], template), [template]);
  });
  it('caps the list but never loses the template', () => {
    const out = composeOptions(['a', 'b', 'c', 'd', 'e'], template, 3);
    assert.equal(out.length, 3);
    assert.equal(out[2], template);
  });
});
