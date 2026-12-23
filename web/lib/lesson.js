// Learning a chapter ("Belajar per bab"): its five steps, how far someone is, and what each step
// asks. Pure functions, tested in test/lesson.test.js; the screens are in app.js. The content comes
// from lessons.json (scripts/bab.py), the story from readings.json and the words from the chapter's set.
//
// Saved per chapter in S.path['hsk1-03'], numbers only, so that two devices merge by the larger one:
//   w      parts of the words finished       c, g, k   story, grammar, sentences finished (1)
//   t      best score of the test, percent   d         when the test was passed
//   at     last time a step was finished
import { cardChoices } from './answer.js';
import { listenChoices } from './drill.js';
import { optionsFor } from './grammar.js';
import { meaningChoices } from './listen.js';
import { shortMeaning } from './placement.js';
import { hanziOnly, isPerson, isWord, knowNames, tileCount } from './sentence.js';

export const STEPS = ['kata', 'cerita', 'tata', 'kalimat', 'tes'];
/** The test of a chapter is passed from this score on, in percent. */
export const PASS = 80;

const mixed = (list, rand) => list.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** A list cut into parts of about `size`, as even as possible: 33 words in parts of 8 are 9, 8, 8, 8. */
export function evenly(list, size) {
  const n = Math.max(1, Math.round(list.length / size));
  const out = [];
  for (let k = 0, from = 0; k < n; k++) {
    const to = from + Math.ceil((list.length - from) / (n - k));
    out.push(list.slice(from, to));
    from = to;
  }
  return out;
}

// ---------- how far someone is ----------

/** Has this word been learned before, in any mode? */
export const known = (c) => (c.lv || 0) > 0 || (c.reps || 0) > 0;

/** The words of a chapter in parts of about eight, one sitting each; how many parts `n` words give. */
export const partsOf = (cards) => (cards.length ? evenly(cards, 8) : []);
export const partCount = (n) => Math.max(1, Math.round(n / 8));

/** The part to go on with after `w` parts were finished: one that holds a word not known yet, or -1. */
export function nextPart(parts, w = 0) {
  const from = (k) => parts.findIndex((part, i) => i >= k && !part.every(known));
  return from(w) >= 0 ? from(w) : from(0);
}

/**
 * For each of STEPS whether it is finished. `cards`: the words in the learner's set (none when it was
 * deleted), `read`: the story's questions were answered. Words known from another mode count too.
 */
export function stepsDone(ch, p = {}, cards = [], read = false) {
  const words = (p.w || 0) >= partCount(cards.length || ch.w) || (cards.length > 0 && cards.every(known));
  return [words, Boolean(p.c || read), Boolean(p.g), Boolean(p.k), Boolean(p.d)];
}

/** The chapter to go on with: the one last worked on, or the first unfinished one after it (then any). */
export function currentChapter(list, path = {}) {
  const at = (c) => (path[c.id] || {}).at || 0;
  const open = (c) => !(path[c.id] || {}).d;
  const last = list.reduce((a, c, k) => (at(c) > at(list[a]) ? k : a), 0);
  return list.slice(last).find(open) || list.find(open) || null;
}

/** Marks what was finished: every number only grows. */
export function noteStep(path, id, fields, now = Date.now()) {
  const p = path[id] || (path[id] = {});
  for (const [k, v] of Object.entries(fields)) p[k] = Math.max(p[k] || 0, v);
  p.at = now;
  return p;
}

// ---------- words ----------

/** The words in the order the story brings them; the others follow as they stand in the set. */
export function storyOrder(cards, story) {
  const first = new Map();
  let text = '';
  for (const para of story.ps) for (const [, words] of para) for (const [w] of words) {
    if (!first.has(w)) first.set(w, text.length);
    text += w;
  }
  const at = (c) => { const k = first.has(c.h) ? first.get(c.h) : text.indexOf(c.h); return k < 0 ? 1e9 : k; };
  return [...cards].sort((a, b) => at(a) - at(b));
}

/**
 * The screens of one part: new words in groups of about four, after each group one question per word
 * (its meaning or its sound), and at the end every word once more, from its meaning. Words known
 * already are only asked at the end; a part that is repeated has questions only.
 */
export function wordPlan(cards, rand = Math.random) {
  const ask = (list) => mixed(mixed(list, rand).map((c, k) => ({ t: k % 2 ? 'suara' : 'arti', c })), rand);
  const fresh = cards.filter((c) => !known(c));
  const out = fresh.length ? evenly(fresh, 4).flatMap((group) => [...group.map((c) => ({ t: 'baru', c })), ...ask(group)]) : ask(cards);
  return [...out, ...mixed(cards, rand).map((c) => ({ t: 'hanzi', c }))];
}

/** Four words to choose from for a question about `c`: by meaning (shown short), by hanzi, or by sound. */
export function wordChoices(t, c, pool, rand = Math.random) {
  if (t === 'suara') return listenChoices(c, pool, 4, rand);
  const opts = cardChoices(c, pool, t === 'arti' ? 'm' : 'h', 4, rand);
  const short = opts.map((o) => shortMeaning(o.m));
  return t === 'arti' ? opts.filter((o, k) => o === c || short.indexOf(short[k]) === k) : opts;
}

// ---------- the story ----------

const cap = (words) => words.map((w, k) => (k ? w : [w[0], w[1].charAt(0).toUpperCase() + w[1].slice(1)]));

/**
 * The story line by line: { zh, words, tr }. In a quote these are the words spoken, `who` is
 * { name, hz }, and `lead` holds what stands before the quote when it says more than "she says".
 */
export function linesOf(story, who = {}) {
  knowNames(Object.entries(story.gl || {}).filter(([, v]) => /^\p{Lu}/u.test(v[0])).map(([h]) => h));
  return story.ps.flat().map(([zh, words, tr], k) => {
    const q = words.findIndex((w) => w[0].includes('“'));
    const m = String(tr).match(/^([^"]*)"(.+)"$/);
    if (!who[k] || q < 0 || !m) return { zh, words, tr };
    const end = (w) => [w[0].replace('”', ''), w[1].replace('”', '')];
    const say = words.slice(q + 1);
    const [name, hz, lead] = who[k];
    const before = zh.split('“')[0];
    return {
      zh: zh.slice(before.length + 1).replace('”', ''),
      words: cap([...say.slice(0, -1), end(say[say.length - 1])].filter((w) => w[0])),
      tr: m[2],
      who: { name, hz },
      ...(lead ? { lead: { zh: before, words: [...words.slice(0, q), ['：', ':']], tr: m[1].trim().replace(/,$/, ':') } } : {}),
    };
  });
}

/** Every sentence on its own: [{ zh, words, tr, quote, n }]. A line whose translation is cut differently stays whole. */
export function piecesOf(lines) {
  const out = [];
  const seen = new Set();
  for (const l of lines) {
    const cut = [[]];
    for (const w of l.words) {
      cut[cut.length - 1].push(w);
      if (/[。！？]/.test(w[0])) cut.push([]);
    }
    const zh = cut.filter((c) => c.length);
    const tr = (l.tr.match(/[^.!?]+[.!?]+/g) || [l.tr]).map((x) => x.trim());
    const list = zh.length === tr.length ? zh.map((words, k) => [words, tr[k]]) : [[l.words, l.tr]];
    for (const [words, t] of list) {
      const text = words.map((w) => w[0]).join('');
      if (!seen.has(text)) out.push({ zh: text, words: cap(words), tr: t, quote: Boolean(l.who), n: out.length });
      seen.add(text);
    }
  }
  return out;
}

/** The clauses that can stand alone (今天很冷，… → 今天很冷。), for stories whose sentences are too long. `n` is their sentence. */
export function clausesOf(pieces) {
  return pieces.flatMap((s) => {
    const cut = [[]];
    for (const w of s.words) { if (w[0] === '，') cut.push([]); else cut[cut.length - 1].push(w); }
    const tr = s.tr.replace(/[.!?]+$/, '').split(/,\s+/);
    if (cut.length < 2 || cut.length !== tr.length) return [];
    return cut.map((words, k) => {
      const whole = k < cut.length - 1 ? [...words, ['。', '.']] : words;
      const mark = whole[whole.length - 1][1];
      return { zh: whole.map((w) => w[0]).join(''), words: cap(whole), tr: tr[k].charAt(0).toUpperCase() + tr[k].slice(1) + mark, quote: s.quote, n: s.n };
    }).filter((c) => count(c) >= 4 && isPerson(c.words[0][0]) && !/时候。$/.test(c.zh));
  });
}

// ---------- sentences and the test ----------

const size = (s) => tileCount(s.words);
const count = (s) => hanziOnly(s.zh).length;
/** A name called out may stand at either end (大文，明天见 = 明天见，大文). */
const calls = ({ words }) => {
  const last = words.length - (isWord(words[words.length - 1]) ? 1 : 2);
  return words.length > 2 && ((words[1][0] === '，' && isPerson(words[0][0])) || (last > 1 && words[last - 1][0] === '，' && isPerson(words[last][0])));
};
/** Sentences to build from tiles: 3 to 9 tiles, at most one comma, and an order that is not a guess. */
export const buildable = (pieces) => pieces.filter((s) => size(s) >= 3 && size(s) <= 9 && s.zh.split('，').length <= 2
  && !/[、：；]/.test(s.zh) && !calls(s));

/** Up to `n` of `list`, no two from the same sentence of the story and none from those in `used` as long as that is possible. */
function pick(list, n, used) {
  const out = [];
  for (const strict of [true, false]) {
    for (const s of list) {
      if (out.length === n) return out;
      if (out.includes(s) || out.some((o) => o.n === s.n) || (strict && used.has(s.n))) continue;
      out.push(s);
    }
  }
  return out;
}

/** The sentence step: up to five sentences to build, short ones first, and three short ones to say. */
export function sentencePlan(pieces, rand = Math.random) {
  const parts = clausesOf(pieces);
  const used = new Set();
  const build = pick([...mixed(buildable(pieces), rand), ...mixed(buildable(parts), rand)], 5, used).sort((a, b) => size(a) - size(b));
  for (const s of build) used.add(s.n);
  const short = (list) => mixed(list.filter((s) => count(s) >= 2 && count(s) <= 10), rand).sort((a, b) => b.quote - a.quote);
  const say = pick([...short(pieces), ...short(parts)], 3, used).sort((a, b) => count(a) - count(b));
  return { build, say };
}

/**
 * The questions of the test: words (4 to 6, by how many the chapter has), a gap for up to three
 * grammar points, two sentences to understand by ear and two to build. Nothing is asked twice.
 */
export function testPlan(ch, { cards, pool = cards, pieces }, rand = Math.random) {
  const kinds = mixed(['arti', 'hanzi', 'suara'], rand);
  const words = mixed(cards, rand).slice(0, cards.length > 20 ? 6 : cards.length > 9 ? 5 : 4)
    .map((c, k) => { const t = kinds[k % 3]; return { t, c, opts: wordChoices(t, c, pool, rand) }; });
  const gaps = mixed(ch.g, rand).slice(0, 3).map((g) => {
    const ex = g.x[Math.floor(rand() * g.x.length)];
    return { t: 'isi', p: g.p, ex, opts: optionsFor(ex, { x: [] }, rand) };
  });
  const parts = clausesOf(pieces);
  const build = pick([...mixed(buildable(pieces).filter((s) => size(s) >= 4), rand), ...mixed(buildable(parts), rand)], 2, new Set());
  const hear = pick(mixed(pieces.filter((s) => count(s) >= 4), rand), 2, new Set(build.map((s) => s.n)))
    .map((s) => ({ t: 'simak', s, ...meaningChoices(s, pieces, 4, rand) }));
  return [...words, ...gaps, ...hear, ...build.map((s) => ({ t: 'susun', s }))];
}
