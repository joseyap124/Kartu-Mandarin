// The days in a row and the week on Beranda (lib/days.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dayOf, daysFrom, learnedOn, mondayOf, streakOn } from '../web/lib/days.js';

test('days: counting over months, years and leap days', () => {
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(addDays('2026-03-29', 1), '2026-03-30', 'a day of 23 hours in Europe');
  assert.equal(addDays('2026-10-25', 1), '2026-10-26', 'a day of 25 hours in Europe');
});

test('the days in a row end when a whole day was left out', () => {
  assert.equal(streakOn({ last: '2026-12-25', n: 9 }, '2026-12-25'), 9);
  assert.equal(streakOn({ last: '2026-12-24', n: 9 }, '2026-12-25'), 9, 'nothing learned yet today');
  assert.equal(streakOn({ last: '2026-12-23', n: 9 }, '2026-12-25'), 0);
  assert.equal(streakOn({ last: '2026-12-26', n: 9 }, '2026-12-25'), 9, 'from a device where it is tomorrow already');
  assert.equal(streakOn({ last: '', n: 0 }, '2026-12-25'), 0); assert.equal(streakOn(undefined, '2026-12-25'), 0);
});

test('a day was learned on when it has answers or is one of the days in a row', () => {
  const streak = { last: '2026-12-24', n: 3 };
  assert.deepEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-25'].map((d) => learnedOn(d, streak, { '2026-12-20': [4, 2], '2026-12-21': [0, 0] })), [true, false, true, true, false]);
  assert.equal(learnedOn('2026-12-24', { last: '', n: 0 }, {}), false);
});

test('the week runs from Monday to Sunday, whatever day it is', () => {
  // 25 December 2026 is a Friday.
  assert.deepEqual(['2026-12-21', '2026-12-25', '2026-12-27', '2026-12-28', '2027-01-01'].map(mondayOf), ['2026-12-21', '2026-12-21', '2026-12-21', '2026-12-28', '2026-12-28']);
  const week = daysFrom(mondayOf('2026-12-25'), 7, { last: '2026-12-25', n: 3 }, { '2026-12-21': [5, 5], '2026-12-26': [1, 1] }, '2026-12-25');
  assert.deepEqual(week.map((d) => d.name), ['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg']);
  assert.deepEqual(week.map((d) => d.learned), [true, false, true, true, true, false, false], 'a day to come counts for nothing');
  assert.deepEqual(week.map((d) => d.now), [false, false, false, false, true, false, false]);
  assert.deepEqual(week.map((d) => d.next), [false, false, false, false, false, true, true]);
  const last = daysFrom('2026-12-26', 7, { last: '2027-01-01', n: 2 }, {}, '2027-01-01');
  assert.deepEqual(last.map((d) => d.name), ['Sb', 'Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm']); assert.equal(last[6].day, '2027-01-01');
  assert.deepEqual(last.map((d) => d.learned), [false, false, false, false, false, true, true]);
});
