/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatPhone, normalizePhone, pickContactPhone, whatsappPhone } from '../phone';

describe('normalizePhone', () => {
  it('keeps international numbers as +digits', () => {
    assert.equal(normalizePhone('+353 (87) 123-4567'), '+353871234567');
    assert.equal(normalizePhone('0049 170 1234567'), '+491701234567');
  });
  it('keeps local numbers as digits, and rejects junk', () => {
    assert.equal(normalizePhone('087 123 4567'), '0871234567');
    assert.equal(normalizePhone('  '), null);
    assert.equal(normalizePhone('12'), null);
    assert.equal(normalizePhone(undefined), null);
  });
});

describe('whatsappPhone', () => {
  it('only works with a country code', () => {
    assert.equal(whatsappPhone('+353 87 123 4567'), '353871234567');
    assert.equal(whatsappPhone('087 123 4567'), null);
  });
});

describe('pickContactPhone', () => {
  it('prefers mobile, else the first number', () => {
    assert.equal(
      pickContactPhone([
        { label: 'home', number: '+353 1 234 5678' },
        { label: 'mobile', number: '+353 87 123 4567' },
      ]),
      '+353871234567',
    );
    assert.equal(pickContactPhone([{ label: 'work', number: '01 234 5678' }]), '012345678');
    assert.equal(pickContactPhone([]), null);
  });
});

describe('formatPhone', () => {
  it('spaces long international numbers and leaves local ones', () => {
    assert.equal(formatPhone('+353871234567'), '+353 871 234 567');
    assert.equal(formatPhone('0871234567'), '0871234567');
  });
});
