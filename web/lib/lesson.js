// Learning a chapter ("Belajar per bab"): its five steps, how far someone is, and what each step
// asks. Pure functions, tested in test/lesson.test.js; the screens are in app.js. The content comes
// from lessons-1.json … (scripts/bab.py), the story from readings.json, and the words, each with an
// example sentence, from the HSK sets: a chapter takes its words from several (ch.k: set → card numbers).
//
// Saved per chapter in S.path['hsk5-03'], numbers only, so that two devices merge by the larger one:
//   v, c    parts of the words, of the story finished     g, k   grammar, sentences finished (1)
//   cr, cn  a story in parts: answers right, asked        t      best score of the test, percent
//   d       when the test was passed                      at     last time a step was finished
// Until 2.0.5 the parts of the words were counted in `w`: those of one set, which a chapter no longer has.
// A chapter made of several texts (ch.tx, HSK 1 to 4) is learned text by text: words, text, grammar. Each text has numbers
// of its own then, told apart by a letter: va, ca, ga for the first one, vb … for the second, and ra, rb … answers right.
import { cardChoices } from './answer.js';
import { listenChoices } from './drill.js';
import { optionsFor } from './grammar.js';
import { meaningChoices } from './listen.js';
import { syllables } from './pinyin.js';
import { shortMeaning } from './placement.js';
import { hanziOnly, isPerson, isWord, knowNames, tileCount } from './sentence.js';

export const STEPS = ['kata', 'cerita', 'tata', 'kalimat', 'tes'];
/** The test of a chapter is passed from this score on, in percent. */
export const PASS = 80;
/** What is saved for text `k` of a chapter: noted('v', 1) is "vb". Only letters: older versions keep nothing else. */
export const noted = (key, k) => key + 'abcdefgh'[k];

/** The steps of a chapter in the order they are taken: STEPS, or those of each of its texts (kata-1, cerita-1, tata-1, kata-2 …), then kalimat and tes. */
export const flowOf = (ch) => (ch.tx ? [...ch.tx.flatMap((_, k) => STEPS.slice(0, 3).map((s) => `${s}-${k + 1}`)), ...STEPS.slice(3)] : STEPS);
/** "kata-2" → ['kata', 1]: the step and the number of its text, counted from 0; undefined for a step of the whole chapter. */
export const stepAt = (name) => { const [step, n] = name.split('-'); return [step, n ? n - 1 : undefined]; };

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

/** In how many parts the story of a chapter is read. */
export const storyParts = (ch) => (ch.c ? ch.c.length : 1);

/**
 * For each step of flowOf(ch) whether it is finished. `cards`: the learner's cards of its words (none as long as a set
 * of them is missing), `read`: the story's questions were answered. Words known from another mode count too.
 */
export function stepsDone(ch, p = {}, cards = [], read = false) {
  const words = (v = 0, list, w) => v >= partCount(list.length || w) || (list.length > 0 && list.every(known));
  const last = [Boolean(p.k), Boolean(p.d)];
  if (!ch.tx) return [words(p.v, cards, ch.w), read || (p.c || 0) >= storyParts(ch), Boolean(p.g), ...last];
  return [...ch.tx.flatMap((x, k) => [words(p[noted('v', k)], textCards(ch, k, cards), x.w), read || Boolean(p[noted('c', k)]), Boolean(p[noted('g', k)])]), ...last];
}

/**
 * What is shown of a chapter where there is little room: its five steps, or its texts and the two steps after them.
 * [{ step, n, to, done }]: `step` is one of STEPS or 'teks' (number `n`), `to` the step of flowOf(ch) to open.
 */
export function stopsOf(ch, done) {
  const flow = flowOf(ch);
  if (!ch.tx) return flow.map((step, k) => ({ step, to: step, done: done[k] }));
  const texts = ch.tx.map((_, k) => {
    const open = done.slice(3 * k, 3 * k + 3).indexOf(false);
    return { step: 'teks', n: k + 1, to: flow[3 * k + Math.max(0, open)], done: open < 0 };
  });
  return [...texts, ...STEPS.slice(3).map((step, k) => ({ step, to: step, done: done[3 * ch.tx.length + k] }))];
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
 * voice; `more` marks a line that goes on after another one of the same speaker.
 */
export function linesOf(story) {
  knowNames(Object.entries(story.gl || {}).filter(([, v]) => /^\p{Lu}/u.test(v[0])).map(([h]) => h));
  if (story.tx) {
    let at = 0;
    const by = story.tx.flatMap((x) => Array.from({ length: x.p }, (_, k) => ({ hz: x.by?.[k], para: k > 0 })));
    return story.ps.flatMap((para) => {
      const { hz, para: later } = by[at++];
      if (!hz) return para.map(([zh, words, tr], k) => ({ zh, words, tr, para: later && !k, said: zh.includes('“') ? quoted(zh, words, tr) : null }));
      const [name, voice] = story.by[hz];
      return para.map(([zh, words, tr], k) => ({ zh, words, tr, para: false, who: { name, hz }, voice, ...(k ? { more: true } : {}) }));
    });
  }
  const starts = new Set();
  story.ps.reduce((k, para) => { starts.add(k); return k + para.length; }, 0);
  return story.ps.flat().map(([zh, words, tr], k) => ({ zh, words, tr, para: k > 0 && starts.has(k), said: zh.includes('“') ? quoted(zh, words, tr) : null }));
}

/** Part `k` of the story: its lines, and the questions asked after it; `at` is the line that answers one (in a story in parts). */
export function storyPart(ch, story, lines, k) {
  if (!ch.c) return { lines, qs: story.q };
  const from = ch.c.slice(0, k).reduce((sum, n) => sum + n, 0);
  return { lines: lines.slice(from, from + ch.c[k]), qs: ch.cq[k].map(([q, at]) => ({ ...(typeof q === 'number' ? story.q[q] : q), at: lines[at] })) };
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
      if (!seen.has(text)) out.push({ zh: text, words: cap(words), tr: t, quote: Boolean(l.who || l.said), n: out.length, ...(l.voice ? { voice: l.voice } : {}) });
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
    if (i === chars.length && words.every(([w, p]) => !p || [...w].every((x) => HAN.test(x)))) out.push({ zh, words, tr, quote: false, n: `x${out.length}` });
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
