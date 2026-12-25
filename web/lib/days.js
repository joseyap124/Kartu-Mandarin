// The days on which something was learned: the days in a row, and a week from Monday on for Beranda. Pure
// functions, tested in test/days.test.js. A day is written as in S.log and S.streak, "2026-12-25", in the
// time of the place where the learner is.

const NAMES = ['Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb', 'Mg'];

/** The day of a date. */
export const dayOf = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
const dateOf = (day, plus = 0) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d + plus); };
/** The day `n` days after `day`; before it when n < 0. */
export const addDays = (day, n) => dayOf(dateOf(day, n));

/** The days in a row as of `today`: none when nothing was learned today or yesterday. `last` is tomorrow when it was synced from a place further east. */
export const streakOn = ({ last = '', n = 0 } = {}, today = dayOf()) => (last >= addDays(today, -1) ? n : 0);

/** Was something learned on `day`? The log of answers says so, or it is one of the days in a row. */
export const learnedOn = (day, { last = '', n = 0 } = {}, log = {}) => Boolean(log[day]?.[0] || (n && last && day <= last && day > addDays(last, -n)));

/** `count` days from `first` on: [{ day, name, learned, now, next }]; `now`: it is today, `next`: it is yet to come. */
export function daysFrom(first, count, streak, log, today = dayOf()) {
  return Array.from({ length: count }, (_, k) => {
    const day = addDays(first, k);
    return { day, name: NAMES[(dateOf(day).getDay() + 6) % 7], learned: day <= today && learnedOn(day, streak, log), now: day === today, next: day > today };
  });
}
/** The Monday of the week a day is in. */
export const mondayOf = (day) => addDays(day, -((dateOf(day).getDay() + 6) % 7));
