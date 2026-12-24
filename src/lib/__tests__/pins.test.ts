/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { livePins, MAX_PINS, movePin, togglePin } from '../pins';

describe('pins', () => {
  it('toggles, adding at the end and keeping at most MAX_PINS', () => {
    assert.deepEqual(togglePin(['a'], 'b'), ['a', 'b']);
    assert.deepEqual(togglePin(['a', 'b'], 'a'), ['b']);
    const full = Array.from({ length: MAX_PINS }, (_, i) => String(i));
    assert.deepEqual(togglePin(full, 'new').at(-1), 'new');
    assert.equal(togglePin(full, 'new').length, MAX_PINS);
  });
  it('moves a pin to a new place', () => {
    assert.deepEqual(movePin(['a', 'b', 'c', 'd'], 'a', 2), ['b', 'c', 'a', 'd']);
    assert.deepEqual(movePin(['a', 'b', 'c', 'd'], 'd', 0), ['d', 'a', 'b', 'c']);
    assert.deepEqual(movePin(['a', 'b'], 'b', 9), ['a', 'b']);
    assert.deepEqual(movePin(['a', 'b'], 'x', 0), ['a', 'b']);
  });
  it('forgets people who were removed', () => {
    assert.deepEqual(livePins(['a', 'b', 'c'], new Set(['c', 'a'])), ['a', 'c']);
  });
});
