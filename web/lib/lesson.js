// Learning a chapter (the tab Belajar): its lessons, how far someone is, and what each lesson asks. Pure functions,
// tested in test/lesson.test.js; the screens are in app.js and lib/play.js. The content comes from lessons-1.json …
// (scripts/bab.py), the story from readings.json, and the words, each with an example sentence, from the HSK sets: a
// chapter takes its words from several (ch.k: set → card numbers).
//
// A chapter has a lesson for each of its texts (ch.tx; HSK 5 and 6: for each part of its one long story), then one that
// builds and says sentences, and the test. Some have a Pinyin lesson (ch.py), after the first text, when a few words are
// known, or one about hanzi (ch.hz). The lesson of a text always takes the same stages in the same order: its words,
// hearing it without the text, reading it, its patterns, and a role to play. Each of them is saved when it is finished,
// so that a lesson left halfway goes on there.
//
// Saved per chapter in S.path['hsk5-03'], numbers only, so that two devices merge by the larger one. A letter tells the
// texts apart: va, ca, ga are the words (in parts), scene and patterns of the first one, vb … those of the second.
//   v?, c?, g?, p?  stages of a text finished (words: how many parts)     r?   questions about it answered right
//   l?  it was heard without the text (1), and the question about it answered right (2); not there until 2.0.19
//   s?, sk          stars of a text, of the sentences (1–3)               y, z   stars of Pinyin, of hanzi
//   k   the sentences finished (1)     t   best score of the test, percent     d   when it was passed
//   at  last time something was finished
// v, c, g: how far the words, the story and the grammar of a long story were until 2.0.14, when it had one step for
// each. They are written along when all its parts are finished: a device with an older version goes by them.
import { cardChoices } from './answer.js';
import { listenChoices } from './drill.js';
import { optionsFor } from './grammar.js';
import { meaningChoices } from './listen.js';
import { syllables } from './pinyin.js';
import { shortMeaning } from './placement.js';
import { hanziOnly, isPerson, isWord, knowNames, tileCount } from './sentence.js';
import { onCard, recOf, toldOf } from './spoken.js';

/** The test of a chapter is passed from this score on, in percent. */
export const PASS = 80;
/** What is saved for text `k` of a chapter: noted('v', 1) is "vb". Only letters: older versions keep nothing else. */
export const noted = (key, k) => key + 'abcdefgh'[k];

/**
 * The levels: the number of the first chapter in its id, and how many there are. (The numbers before them were those of
 * chapters that were written anew: BEFORE.)
 */
export const CHAPTERS = { 1: [41, 15], 2: [21, 15], 3: [31, 18], 4: [31, 20], 5: [1, 45], 6: [1, 49] };
/** What is saved of the chapters of a level, in their order. */
const pathIn = (lv, path) => Array.from({ length: CHAPTERS[lv][1] }, (_, k) => path[`hsk${lv}-${String(CHAPTERS[lv][0] + k).padStart(2, '0')}`] || {});
/** How many chapters of a level were passed. */
export const passedIn = (lv, path = {}) => pathIn(lv, path).filter((p) => p.d).length;

const LESSON_STAR = /^(s[a-z]|y|z)$/; // sa, sb … of the texts, sk of the sentences, y Pinyin, z Hanzi
/** All stars earned in the chapters of a level: those of their lessons and of their tests. */
export const starsIn = (lv, path = {}) => pathIn(lv, path).reduce((sum, p) => sum + starsOf('tes', p) + Object.keys(p).reduce((n, k) => n + (LESSON_STAR.test(k) ? Math.min(3, p[k]) : 0), 0), 0);

/** The lessons of a chapter in the order they are taken: teks-1, pinyin, teks-2 …, hanzi, kalimat, tes. */
export function flowOf(ch) {
  const [first, ...more] = ch.tx.map((_, k) => `teks-${k + 1}`);
  return [first, ...(ch.py ? ['pinyin'] : []), ...more, ...(ch.hz ? ['hanzi'] : []), 'kalimat', 'tes'];
}
/** "teks-2" → ['teks', 1]: the kind of lesson and the number of its text, counted from 0; undefined for one of the whole chapter. */
export const stepAt = (name) => { const [step, n] = name.split('-'); return [step, n ? n - 1 : undefined]; };
/** Is the chapter one long story, learned in parts (HSK 5 and 6)? Its parts have no title of their own. */
export const inParts = (ch) => ch.tx[0].t === undefined;
/** The stages of the lesson of text `k`: its words, hearing it, reading it (cerita), its patterns, a role. */
export const stagesOf = (ch, k) => [...(ch.tx[k].w ? ['kata'] : []), 'dengar', 'cerita', ...(patternsOf(ch, k).length ? ['tata'] : []), ...(ch.tx[k].d || ch.tx[k].rp ? ['peran'] : [])];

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

/** The part to go on with after `v` parts were finished: one that holds a word not known yet, or -1. */
export function nextPart(parts, v = 0) {
  const from = (k) => parts.findIndex((part, i) => i >= k && !part.every(known));
  return from(v) >= 0 ? from(v) : from(0);
}

/** The cards of the words of text `k`. */
export const textCards = (ch, k, cards) => cards.filter((c) => { const [set, n] = String(c.id).split(':'); return Boolean(ch.tx[k].k[set]?.includes(Number(n))); });

/** The patterns of text `k`: one, or two where a sentence shows each. */
export function patternsOf(ch, k) {
  const from = ch.c.slice(0, k).reduce((sum, n) => sum + n, 0);
  return ch.g.filter((g) => g.s >= from && g.s < from + ch.c[k]);
}

/** Meanings to reach by changing the parts of a sentence (swap.json), as the option of every slot: `n` of them, as different as can be. */
export function goalsOf(table, n = 1, rand = Math.random) {
  const pick = () => table.o.map((list) => Math.floor(rand() * list.length));
  const out = [pick()];
  while (out.length < n) { const last = out[out.length - 1]; out.push(last.map((k, i) => (k + 1 + Math.floor(rand() * (table.o[i].length - 1))) % table.o[i].length)); }
  return out;
}
/** What the sentence means with these options. */
export function meantBy(table, goal) {
  const s = table.t.replace(/\{(\d)\}/g, (_, n) => table.o[n - 1][goal[n - 1]][1]);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Which stages of text `k` are finished: { kata, dengar, cerita, tata }. `cards`: the learner's cards of the chapter's words
 * (none as long as a set of them is missing), `read`: the story's questions were answered in Bacaan. Words known from
 * another mode count too, and a text that was read need not be heard first.
 */
export function textDone(ch, k, p = {}, cards = [], read = false) {
  const long = inParts(ch); const list = textCards(ch, k, cards); const { w } = ch.tx[k];
  const cerita = read || Boolean(p[noted('c', k)]) || (long && (p.c || 0) > k);
  return {
    kata: !w || (p[noted('v', k)] || 0) >= partCount(list.length || w) || (list.length > 0 && list.every(known)) || (long && (p.v || 0) >= partCount(ch.w)),
    dengar: cerita || Boolean(p[noted('l', k)]),
    cerita,
    tata: Boolean(p[noted('g', k)]) || !patternsOf(ch, k).length || (long && Boolean(p.g)),
  };
}
/** The stages of text `k` that are left, in their order; the last one is the role, as long as it was not played. */
export function stagesLeft(ch, k, p = {}, cards = [], read = false) {
  const did = { ...textDone(ch, k, p, cards, read), peran: Boolean(p[noted('p', k)]) };
  return stagesOf(ch, k).filter((s) => !did[s]);
}
/** For each lesson of flowOf(ch) whether it is finished. A role is only for who wants more: a text is finished without it. */
export function stepsDone(ch, p = {}, cards = [], read = false) {
  return flowOf(ch).map((name) => {
    const [step, k] = stepAt(name);
    if (step === 'teks') return Boolean(p[noted('s', k)]) || Object.values(textDone(ch, k, p, cards, read)).every(Boolean);
    return Boolean(p[{ pinyin: 'y', hanzi: 'z', kalimat: 'k', tes: 'd' }[step]]);
  });
}
/**
 * The lesson to go on with: the first open one after the last that is finished, else the first open one; undefined when
 * all are. Pinyin does not count for that: until 2.0.19 it came before the first text.
 */
export function nextStep(ch, done) {
  const flow = flowOf(ch);
  const last = flow.reduce((at, name, k) => (done[k] && name !== 'pinyin' ? k : at), -1);
  return flow.find((_, k) => k > last && !done[k]) || flow[done.indexOf(false)];
}

/** Stars for answers right at the first try: `right` of `asked`. */
export const starsFor = (right, asked) => (!asked || right / asked >= 0.9 ? 3 : right / asked >= 0.7 ? 2 : 1);
/** The stars of a finished lesson; 0: finished with an older version, which gave none. */
export function starsOf(name, p = {}) {
  const [step, k] = stepAt(name);
  if (step === 'tes') return !p.d || !p.t ? 0 : p.t >= 95 ? 3 : p.t >= 88 ? 2 : 1;
  return p[{ pinyin: 'y', hanzi: 'z', kalimat: 'sk' }[step] || noted('s', k)] || 0;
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

/**
 * The levels that were written anew: the number of their first chapter before that, and how many there were. Those of
 * today go on after these numbers, because what was finished is kept by chapter.
 */
const BEFORE = { 1: [21, 20], 2: [1, 15], 3: [1, 21], 4: [1, 29] };
/**
 * Whoever was in the middle of a level goes on at the same place: a chapter of today counts as passed when as large a
 * share of the chapters of before was passed, from the first one on: chapter 6 of 15 when 1 to 8 of 20 were. HSK 1 had
 * others still until 2.0.5, one for each of its sets: there it is those a chapter's words come from. Returns whether
 * that is news.
 */
export function carryOver(list, path) {
  let news = false;
  const passed = (ids) => { const at = ids.map((id) => (path[id] || {}).d || 0); return at.every(Boolean) ? Math.max(...at) : 0; };
  list.forEach((ch, k) => {
    if (!BEFORE[ch.lv] || (path[ch.id] || {}).d) return;
    const [from, had] = BEFORE[ch.lv];
    const first = Array.from({ length: Math.ceil((k + 1) * had / list.length) }, (_, i) => `hsk${ch.lv}-${String(from + i).padStart(2, '0')}`);
    const d = passed(first) || (ch.lv === 1 ? passed(Object.keys(ch.k)) : 0);
    if (!d) return;
    path[ch.id] = { ...path[ch.id], d };
    news = true;
  });
  return news;
}

// ---------- words ----------

/** The words in the order the story brings them; the others follow as they stand. */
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
 * The screens of one part: new words in stacks of about four cards, after each of them a question about every word (its
 * picture where it has one: `pictured`, else its sound or its meaning), and at the end the words are matched with their
 * meanings, five at a time. Words known already are only asked; a part that is repeated has no cards.
 */
export function wordPlan(cards, rand = Math.random, pictured = () => false) {
  const ask = (list) => { let n = Math.floor(rand() * 2); return mixed(list, rand).map((c) => ({ t: pictured(c) ? 'gambar' : ['suara', 'arti'][n++ % 2], c })); };
  const fresh = cards.filter((c) => !known(c)); const old = cards.filter(known);
  const groups = fresh.length ? evenly(fresh, 4) : [];
  const pairs = evenly(alone(mixed(cards, rand)), 5).filter((list) => list.length > 2);
  return [...groups.flatMap((list) => [{ t: 'kartu', list }, ...ask(list)]), ...ask(old), ...pairs.map((list) => ({ t: 'jodoh', list }))];
}
/** Words to match with their meanings: of those with the same short meaning, or the same hanzi, only one. */
function alone(cards) {
  const seen = new Set();
  return cards.filter((c) => { const keys = [c.h, shortMeaning(c.m)]; const ok = !keys.some((k) => seen.has(k)); keys.forEach((k) => seen.add(k)); return ok; });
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

/** What is said in a line with one quote at its end, 妈妈说：“好。”, without the marks; null when it is written in another way. */
function quoted(zh, words, tr) {
  const q = words.findIndex((w) => w[0].includes('“'));
  const [, mean, more] = tr.split(/"(?=.)/);
  const say = words.slice(q + 1).map((w) => [w[0].replace('”', ''), w[1].replace('”', '')]).filter((w) => w[0]);
  const text = say.map((w) => w[0]).join('');
  if (q < 0 || !mean || more !== undefined || !zh.endsWith(`“${text}”`)) return null;
  return { zh: text, words: cap(say), tr: mean.replace('"', '').trim() };
}

/**
 * The story line by line: { zh, words, tr, para, said }: `para` marks the start of a new paragraph, `said` is what is
 * spoken in the line. In a story made of several texts the dialogues say who speaks, `who` { name, hz }, and with which
 * voice; `more` marks a line that goes on after another one of the same speaker. `rec` is the recording (lib/spoken.js).
 */
export function linesOf(story) {
  knowNames(Object.entries(story.gl || {}).filter(([, v]) => /^\p{Lu}/u.test(v[0])).map(([h]) => h));
  if (story.tx) {
    let at = 0;
    const by = story.tx.flatMap((x) => Array.from({ length: x.p }, (_, k) => ({ hz: x.by?.[k], para: k > 0 })));
    return story.ps.flatMap((para) => {
      const { hz, para: later } = by[at++];
      if (!hz) { const rec = toldOf(story.id, at - 1); return para.map(([zh, words, tr], k) => ({ zh, words, tr, para: later && !k, said: zh.includes('“') ? quoted(zh, words, tr) : null, rec })); }
      const [name, voice] = story.by[hz];
      return para.map(([zh, words, tr], k) => ({ zh, words, tr, para: false, who: { name, hz }, voice, rec: recOf(story.id, hz), ...(k ? { more: true } : {}) }));
    });
  }
  return story.ps.flatMap((para, n) => para.map(([zh, words, tr], k) => ({ zh, words, tr, para: n > 0 && !k, said: zh.includes('“') ? quoted(zh, words, tr) : null, rec: toldOf(story.id, n) })));
}

/** Text (or part) `k` of the story: its lines, and the questions about it; `at` is the line that answers one. */
export function storyPart(ch, story, lines, k) {
  const from = ch.c.slice(0, k).reduce((sum, n) => sum + n, 0);
  return { lines: lines.slice(from, from + ch.c[k]), qs: ch.cq[k].map(([q, at]) => ({ ...(typeof q === 'number' ? story.q[q] : q), at: lines[at] })) };
}

/** The question to answer by ear, before the text is seen: the first of several. The only one of a text waits for the line that answers it. */
export const byEar = (qs) => (qs.length > 1 ? qs[0] : null);

/**
 * The role to play in a dialogue: { me, turns: [{ line, before, opts }] }. `me` is who the learner speaks for: Ani where
 * she takes part, else whoever answers most. Up to three of their lines are asked, each after what was said `before`
 * it, with two other lines of the dialogues of the chapter to choose from (`lines`: all of them).
 */
export function rolePlan(part, lines, rand = Math.random) {
  const names = [...new Set(part.map((l) => l.who.hz))];
  const good = (l) => { const n = hanziOnly(l.zh).length; return !l.more && n >= 2 && n <= 22; };
  const asked = (hz) => part.filter((l, k) => l.who.hz === hz && good(l) && (k === 0 || part[k - 1].who.hz !== hz));
  const me = names.includes('安妮') && asked('安妮').length ? '安妮' : names.reduce((a, b) => (asked(b).length > asked(a).length ? b : a));
  const mine = asked(me);
  // The first, the last and one between them, in their order.
  const some = mine.length > 3 ? [mine[0], mine[Math.floor(mine.length / 2)], mine[mine.length - 1]] : mine;
  const same = (a, b) => { const [x, y] = [a, b].map((l) => hanziOnly(l.zh)); return x.includes(y) || y.includes(x) || a.tr === b.tr; };
  return { me, turns: some.map((line) => {
    const k = part.indexOf(line); const size = hanziOnly(line.zh).length;
    const others = mixed(lines.filter((l) => l.who && l !== line && good(l) && !same(l, line)), rand).sort((a, b) => Math.abs(hanziOnly(a.zh).length - size) - Math.abs(hanziOnly(b.zh).length - size));
    const wrong = [];
    for (const l of others) if (wrong.length < 2 && !wrong.some((o) => same(o, l))) wrong.push(l);
    return { line, before: part.slice(0, k).filter((_, i, all) => all.slice(i).every((l) => l.who.hz === all[all.length - 1].who.hz)), opts: mixed([line, ...wrong], rand) };
  }) };
}

/**
 * The role to play after the story of HSK 5 and 6, in a dialogue of its own (roles.json): { part, me, s, turns } as above.
 * Here every line of the learner is asked, after all that was said since the one before, with the wrong ones written for it.
 */
export function roleOf({ s, me, by, l }, id, rand = Math.random) {
  const part = l.map(([zh, words, tr, hz]) => ({ zh, words, tr, para: false, who: { name: by[hz][0], hz }, voice: by[hz][1], rec: recOf(id, hz) }));
  const mine = part.map((line, k) => (line.who.hz === me ? k : -1)).filter((k) => k >= 0);
  return { part, me, s, turns: mine.map((k, n) => ({ line: part[k], before: part.slice(n ? mine[n - 1] + 1 : 0, k), opts: mixed([part[k], ...l[k][4].map((words) => ({ zh: words.map(([w]) => w).join(''), words }))], rand) })) };
}

/**
 * The sentences of a story on their own: [{ zh, words, tr, quote, n }]. A line of several sentences is cut when its
 * translation is cut in the same way; in the long stories (HSK 4–6), translated more freely, only lines of one sentence count.
 */
export function piecesOf(lines, lv = 1) {
  const out = [];
  const seen = new Set();
  for (const l of lines) {
    const s = l.said || l;
    if (/[“”]/.test(s.zh) || /"/.test(s.tr) || !/[。！？]$/.test(s.zh)) continue; // a quote that goes on, words after it, or a line that only leads to the next one
    const cut = [[]];
    for (const w of s.words) {
      cut[cut.length - 1].push(w);
      if (/[。！？]/.test(w[0])) cut.push([]);
    }
    const zh = cut.filter((c) => c.length);
    const tr = (s.tr.match(/[^.!?]+[.!?]+/g) || [s.tr]).map((x) => x.trim());
    const list = zh.length === tr.length && (lv < 4 || zh.length === 1) ? zh.map((words, k) => [words, tr[k]]) : lv < 4 ? [[s.words, s.tr]] : [];
    for (const [words, t] of list) {
      const text = words.map((w) => w[0]).join('');
      if (!seen.has(text)) out.push({ zh: text, words: cap(words), tr: t, quote: Boolean(l.who || l.said), n: out.length, ...(l.voice ? { voice: l.voice } : {}), ...(l.rec ? { rec: l.rec } : {}) });
      seen.add(text);
    }
  }
  return out;
}

const HAN = /\p{Script=Han}/u;
/**
 * The example sentences of cards ("汉字。 Pinyin. — Arti.") in the shape of piecesOf(), cut into words as their
 * pinyin is written. An example in another shape, one the learner wrote, is left out.
 */
export function examplesOf(cards) {
  const out = [];
  for (const c of cards) {
    const [, zh, py, tr] = String(c.ex || '').match(/^(\S+) ([^—]+) — (.+)$/u) || [];
    if (!zh || out.some((s) => s.zh === zh)) continue;
    const chars = [...zh]; const words = [];
    let i = 0;
    const marks = () => { while (i < chars.length && !HAN.test(chars[i])) words.push([chars[i++], '']); };
    for (const t of py.split(/\s+/)) {
      const p = t.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
      if (!p) continue;
      marks();
      let n = syllables(p).length;
      if (p.endsWith('r') && chars[i + n] === '儿') n++;
      words.push([chars.slice(i, i + n).join(''), p]);
      i += n;
    }
    marks();
    if (i === chars.length && words.every(([w, p]) => !p || [...w].every((x) => HAN.test(x)))) out.push({ zh, words, tr, quote: false, n: `x${out.length}`, rec: onCard(c) });
  }
  return out;
}

/** Those of the sentences that are made of `words` (a Set of hanzi) alone: nobody is asked for a word that comes later. */
export function familiar(list, words) {
  return list.filter((s) => {
    const h = [...hanziOnly(s.zh)];
    const ends = [true]; // where a cut into these words can end
    for (let i = 0; i < h.length; i++) for (let k = 1; ends[i] && k <= 6 && i + k <= h.length; k++) if (words.has(h.slice(i, i + k).join(''))) ends[i + k] = true;
    return Boolean(ends[h.length]);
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
  && !/[、：；…]/.test(s.zh) && !calls(s));

/** Takes up to `n` sentences from the lists, the first list first; none that was taken before (`used`). */
function take(lists, n, used) {
  const out = [];
  for (const s of lists.flat()) {
    if (out.length === n) break;
    if (used.has(s.zh)) continue;
    used.add(s.zh);
    out.push(s);
  }
  return out;
}

/**
 * The sentence step: five sentences to build, short ones first, and three to say (none of one word, as 不客气！ is). They come from the story
 * (`pieces`) and from the examples of the chapter's words.
 */
export function sentencePlan(ch, { pieces, examples = [] }, rand = Math.random) {
  const used = new Set();
  const [story, words] = [pieces, examples].map((list) => mixed(buildable(list), rand));
  const build = [...take([story], 3, used), ...take([words, story], 2, used)];
  build.push(...take([story, words], 5 - build.length, used));
  const short = (list) => mixed(list.filter((s) => count(s) >= 4 && s.words.filter(isWord).length > 1 && count(s) <= (ch.lv > 3 ? 14 : 10)), rand).sort((a, b) => b.quote - a.quote);
  const say = take([short(pieces), short(examples)], 3, used);
  return { build: build.sort((a, b) => size(a) - size(b)), say: say.sort((a, b) => count(a) - count(b)) };
}

/** A question about what `s` means, by ear. The wrong meanings are those of other sentences of the chapter. */
export const hearing = (s, pool, rand = Math.random) => ({ t: 'simak', s, ...meaningChoices(s, pool, 4, rand) });
/** Sentences good to understand by ear: neither a single word nor a whole paragraph. */
export const hearable = (pieces) => pieces.filter((s) => count(s) >= 4 && count(s) <= 24);

/**
 * The questions of the test: words (4 to 8, by how many the chapter has), a gap for up to three grammar
 * points, two sentences to understand by ear and two to build, one of each from the story and one from the
 * examples of the words. Nothing is asked twice.
 */
export function testPlan(ch, { cards, pool = cards, pieces, examples = [] }, rand = Math.random) {
  const kinds = mixed(['arti', 'hanzi', 'suara'], rand);
  const n = cards.length;
  const words = mixed(cards, rand).slice(0, n > 30 ? 8 : n > 20 ? 6 : n > 9 ? 5 : 4)
    .map((c, k) => { const t = kinds[k % 3]; return { t, c, opts: wordChoices(t, c, pool, rand) }; });
  const gaps = mixed(ch.g, rand).slice(0, 3).map((g) => {
    const ex = g.x[Math.floor(rand() * g.x.length)];
    return { t: 'isi', p: g.p, ex, ...optionsFor(ex, rand) };
  });
  const used = new Set();
  const two = (fit) => {
    const [story, more] = [pieces, examples].map((list) => mixed(fit(list), rand));
    const got = [...take([story], 1, used), ...take([more], 1, used)];
    return [...got, ...take([story, more], 2 - got.length, used)];
  };
  const build = two((list) => buildable(list).filter((s) => size(s) >= 4));
  const hear = two(hearable).map((s) => hearing(s, [...pieces, ...examples], rand));
  return [...words, ...gaps, ...hear, ...build.map((s) => ({ t: 'susun', s }))];
}
