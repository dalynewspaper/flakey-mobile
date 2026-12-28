/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { birthdayToShare, groupError, inviteLink, inviteMessage, inviteTokenFrom, whatGroupSees } from '../groups';

const token = '0123456789abcdef0123456789abcdef';

describe('invite links', () => {
  it('reads its own link, a whole message, the app link and a bare token', () => {
    for (const text of [
      inviteLink(token),
      inviteMessage('The Byrnes', token),
      `flakey://join/${token}`,
      ` ${token.toUpperCase()} `,
      `${inviteLink(token)}?utm=x`,
    ]) {
      assert.equal(inviteTokenFrom(text), token, text);
    }
  });

  it('ignores anything else', () => {
    for (const text of [
      '',
      null,
      'https://flakey.app/shared/abc',
      `https://example.com/join/${token}`,
      `${inviteLink(token)}ab`,
      'flakey://auth/callback',
    ]) {
      assert.equal(inviteTokenFrom(text), null, String(text));
    }
  });
});

describe('what a group receives', () => {
  it('never sends coworkers the year', () => {
    assert.equal(birthdayToShare('coworkers', '1988-02-29', true), '1904-02-29');
    assert.match(whatGroupSees('coworkers'), /never the year/);
  });

  it('sends the year to family only when it is known', () => {
    assert.equal(birthdayToShare('family', '1988-05-06', true), '1988-05-06');
    assert.equal(birthdayToShare('friends', '2026-05-06', false), '1904-05-06');
  });
});

describe('groupError', () => {
  it('explains known errors and falls back for the rest', () => {
    assert.match(groupError({ message: 'group_full' }), /full/);
    assert.match(groupError({ message: 'invalid_group_name' }), /group a name/);
    assert.match(groupError(new Error('Network request failed')), /connection/);
    assert.match(groupError(null), /connection/);
  });
});
