import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countUrl, GOATCOUNTER } from '../web/lib/stats.js';

test('GoatCounter: one count for "/", the referring site without its path, nothing without a code', () => {
  assert.equal(countUrl({ code: '' }), '');
  assert.equal(countUrl({ code: 'x.evil.com/' }), '', 'only a plain site code');
  const u = new URL(countUrl({ code: 'xiaoka', referrer: 'https://wa.me/some/path?secret=1', width: 390, height: 844, dpr: 3, rnd: 0.123456789 }));
  assert.equal(u.host, 'xiaoka.goatcounter.com');
  assert.equal(u.pathname, '/count');
  assert.equal(u.searchParams.get('p'), '/');
  assert.equal(u.searchParams.get('r'), 'https://wa.me');
  assert.equal(u.searchParams.get('s'), '390,844,3');
  assert.equal(new URL(countUrl({ code: 'xiaoka', referrer: 'bukan url' })).searchParams.get('r'), '');
  assert.match(GOATCOUNTER, /^[a-z0-9-]*$/);
});
