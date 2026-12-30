// lib/pull.js: when a sheet that was pulled down closes, and how fast the finger was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closes, speedAt } from '../web/lib/pull.js';

test('closes: far enough down or thrown down; not when thrown up again or hardly moved', () => {
  const tall = 820; const low = 300;
  assert.equal(closes(120, tall, 0), false, 'let go near its place');
  assert.equal(closes(240, tall, 0), true, 'let go far down');
  assert.equal(closes(90, low, 0), true, 'a low sheet has a shorter way');
  assert.equal(closes(40, tall, 0.9), true, 'short but fast');
  assert.equal(closes(8, tall, 2), false, 'a tap that slipped');
  assert.equal(closes(400, tall, -0.8), false, 'thrown up: changed their mind');
  assert.equal(closes(400, tall, -0.05), true, 'a finger that trembles is not thrown');
});

test('speedAt: the last 40 ms count, and a finger that rested has no speed', () => {
  const down = [[0, 300], [8, 310], [16, 320], [24, 330]];
  assert.equal(speedAt(down, 30), 1.25);
  assert.equal(speedAt(down, 90), 0);
  assert.equal(speedAt([[0, 300]], 4), 0);
  assert.equal(speedAt([], 4), 0);
  assert.ok(speedAt([[0, 300], [60, 500], [100, 700], [116, 680], [132, 640]], 134) < 0, 'down for long, up at the end');
});
