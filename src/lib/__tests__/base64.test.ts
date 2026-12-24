/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { base64ToArrayBuffer, fitWithin, storagePathFromPublicUrl } from '../base64';

describe('base64ToArrayBuffer', () => {
  it('decodes with and without padding', () => {
    for (const s of ['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar', '\u00ff\u0000\u0080 photo']) {
      const b64 = Buffer.from(s, 'latin1').toString('base64');
      assert.deepEqual(Buffer.from(base64ToArrayBuffer(b64)), Buffer.from(s, 'latin1'), s);
      assert.deepEqual(Buffer.from(base64ToArrayBuffer(b64.replace(/=+$/, ''))), Buffer.from(s, 'latin1'), s);
    }
  });
  it('ignores a data URI prefix and line breaks', () => {
    assert.equal(Buffer.from(base64ToArrayBuffer('data:image/jpeg;base64,aGVs\nbG8=')).toString(), 'hello');
  });
});

describe('fitWithin', () => {
  it('scales the long side down and never up', () => {
    assert.deepEqual(fitWithin(4032, 3024, 1600), { width: 1600, height: 1200 });
    assert.deepEqual(fitWithin(3024, 4032, 600), { width: 450, height: 600 });
    assert.equal(fitWithin(500, 400, 600), null);
  });
});

describe('storagePathFromPublicUrl', () => {
  const base = 'https://x.supabase.co/storage/v1/object/public/people-images/';
  it('finds our own uploads, with or without the web custom: prefix', () => {
    assert.equal(storagePathFromPublicUrl(`${base}u1/p1-1.jpg`, 'people-images'), 'u1/p1-1.jpg');
    assert.equal(storagePathFromPublicUrl(`custom:${base}u1/p%201.jpg?t=1`, 'people-images'), 'u1/p 1.jpg');
  });
  it('ignores other images', () => {
    assert.equal(storagePathFromPublicUrl('fun-12', 'people-images'), null);
    assert.equal(storagePathFromPublicUrl('https://api.dicebear.com/x.png', 'people-images'), null);
    assert.equal(storagePathFromPublicUrl(null, 'people-images'), null);
  });
});
