/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { draftMessage, whatsappUrl } from '../whatsapp';

describe('whatsapp', () => {
  it('marks the occasion on the day', () => {
    assert.equal(draftMessage('Sam', { eventType: 'birthday', daysUntil: 0 }), 'Happy birthday, Sam! Hope you have a lovely day.');
    assert.match(draftMessage('Mum', { eventType: 'mothers_day', daysUntil: 0 }), /^Happy Mother's Day, Mum!/);
  });

  it('asks about plans before a birthday', () => {
    assert.equal(draftMessage('Sam', { eventType: 'birthday', daysUntil: 1 }), 'Hi Sam! Your birthday is tomorrow. Any plans?');
    assert.equal(draftMessage('Sam', { eventType: 'birthday', daysUntil: 5 }), 'Hi Sam! Your birthday is in 5 days. Any plans?');
  });

  it('falls back to a check-in', () => {
    assert.equal(draftMessage('Sam'), 'Hi Sam, thinking of you. How are you doing?');
    assert.equal(draftMessage('Sam', { eventType: 'christmas', daysUntil: 3 }), 'Hi Sam, thinking of you. How are you doing?');
  });

  it('encodes the text into a wa.me link', () => {
    assert.equal(whatsappUrl("Hi Sam & co, it's 5?"), 'https://wa.me/?text=Hi%20Sam%20%26%20co%2C%20it\'s%205%3F');
  });
});
