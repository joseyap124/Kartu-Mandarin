// Simulasi ujian HSK 3.0: a full mock exam per level with the section sizes reported for the new
// HSK 3.0 written exam (listening, reading, and from level 2 writing). The questions are made
// from the app's own word list (dict.json) and graded readings (readings.json), not from real
// exam papers. Pure, tested in test/mock.test.js.

import { isWord, sentencesOf, textsOf, tilesFor, hanziOnly, orderOk } from './sentence.js';
import { levelWords } from './exam.js';
import { alike } from './answer.js';
import { recOf, toldOf } from './spoken.js';

// Questions per section [listening, reading, writing] and minutes, by level. The counts follow
// what HSK preparation sites report for HSK 3.0 (40/60/70/70/72/82 questions). The minutes are
// the written-exam times in CTI's notice for the 2nd global HSK 3.0 trial (20 Sep 2026):
// 35/55/78/80/105/120, without the 5 minutes for personal details; another CTI news item gives
// about 5 minutes more for levels 4-6.
export const FORMAT = {
  1: { L: 20, R: 20, W: 0, min: 35 },
  2: { L: 25, R: 25, W: 10, min: 55 },
  3: { L: 30, R: 30, W: 10, min: 78 },
  4: { L: 32, R: 32, W: 6, min: 80 },
  5: { L: 35, R: 35, W: 2, min: 105 },
  6: { L: 40, R: 40, W: 2, min: 120 },
};
// Longest text (characters, punctuation included) read aloud in the listening section.
export const LISTEN_MAX = { 1: 150, 2: 200, 3: 300, 4: 400, 5: 500, 6: 600 };
export const SECTIONS = { L: 'Mendengar', R: 'Membaca', W: 'Menulis' };
export const PASS_PCT = 60; // of the total, as in the HSK 2.0 scoring; HSK 3.0 cut scores are not published here

const shuffleWith = (rand) => (list) => {
  const b = [...list];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};
const plain = (p) => String(p).normalize('NFD').replace(/[̀-ͯ\s'’-]/g, '').toLowerCase();

/** Choices: the right one plus up to n-1 others that look different, in random order. */
function choices(right, others, n, keyOf, mix) {
  const seen = new Set([keyOf(right)]);
  const out = [right];
  for (const o of others) {
    if (out.length === n) break;
    const k = keyOf(o);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(o);
  }
  const opts = mix(out);
  return { opts, answer: opts.indexOf(right) };
}

/**
 * Builds a mock exam: { lv, min, qs: [...] }. Every question has `sec` (L, R or W) and `type`:
 * lw (hear a word, pick the hanzi), ltf (hear a sentence, true or false), lsm (hear a sentence,
 * pick its meaning), lpq (hear a text, answer a question), rvoc (word meaning), rblank (pick the
 * word for the gap), rsm (sentence meaning), rpq (read a text, answer), wo (put words in order),
 * wh (write the hanzi for the pinyin). Choice questions have `opts` and `answer` (index).
 */
export function buildMock({ words, readings, lv, rand = Math.random }) {
  const mix = shuffleWith(rand);
  const f = FORMAT[lv];
  const vocab = mix(levelWords(words, lv));
  const below = new Map(); // hanzi → word, for every word up to this level
  const levelOfWord = new Map();
  for (let l = 1; l <= lv; l++) for (const w of levelWords(words, l)) if (!below.has(w.h)) { below.set(w.h, w); levelOfWord.set(w.h, l); }
  // Sentences of this level first, then of the levels below, never one twice.
  let sents = [];
  const seen = new Set();
  for (let l = lv; l >= 1 && sents.length < 140; l--) {
    for (const s of mix(sentencesOf(readings, l))) if (!seen.has(s.zh)) { seen.add(s.zh); sents.push(s); }
  }
  const take = (n, ok = () => true) => {
    const got = [];
    sents = sents.filter((s) => { if (got.length < n && ok(s)) { got.push(s); return false; } return true; });
    return got;
  };
  // Wrong meanings come from the same text first (same people and setting), closest in length, so
  // neither the topic nor the length gives the answer away; then from the other texts of the level.
  const trOf = (p) => p.ps.flat().map((x) => x[2]);
  const levelTr = readings.filter((p) => p.lv === lv).flatMap(trOf);
  const trOthers = (s) => {
    const pid = s.id.split(':')[0];
    const near = (list) => mix([...new Set(list)]).filter((t) => t !== s.tr)
      .map((t) => [t, Math.abs(t.length - s.tr.length) / Math.max(t.length, s.tr.length)]).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
    const own = readings.find((p) => p.id === pid);
    return [...near(own ? trOf(own) : []).filter((t, k, l) => k < 8), ...near(levelTr)];
  };
  // Listening texts must be short (a story chapter of 1000-1800 hanzi read in full takes several
  // minutes): texts up to LISTEN_MAX[lv] characters, or the shortest ones if too few. Reading: any.
  const hz = (p) => p.ps.flat().reduce((n, x) => n + x[0].length, 0);
  const withQ = readings.filter((p) => p.lv === lv && p.q.length).flatMap(textsOf);
  // One or two texts of three questions, or more of them when a text has fewer.
  const pL = lv <= 2 ? 1 : 2;
  const fit = withQ.filter((p) => hz(p) <= LISTEN_MAX[lv]);
  const listen = []; let asked = 0;
  for (const p of fit.length >= pL ? mix(fit) : [...withQ].sort((x, y) => hz(x) - hz(y))) if (asked < 3 * pL) { listen.push(p); asked += p.q.length; }
  const passages = [...listen, ...mix(withQ.filter((p) => !listen.includes(p)))];
  const qs = [];
  /** Who reads paragraph `k` of a passage: the speaker of a dialogue, or whoever tells the story. */
  const saidBy = (p, k) => { const id = p.id.replace(/\/.*/, ''); const hz = p.says?.[k]; return hz ? { voice: p.by[hz][1], rec: recOf(id, hz) } : { rec: toldOf(id, (p.at || 0) + k) }; };
  const passageQs = (p, sec) => p.q.map((q) => {
    const idx = mix(q.o.map((_, k) => k));
    return { sec, type: sec === 'L' ? 'lpq' : 'rpq', pid: p.id, title: p.t, text: p.ps.map((para, k) => (p.says ? `${p.says[k]}：` : '') + para.map((s) => s[0]).join('')).join('\n'), ps: p.ps, ...(p.says ? { says: p.says } : {}), by: p.ps.map((_, k) => saidBy(p, k)), q: q.q, opts: idx.map((k) => q.o[k]), answer: idx.indexOf(q.a) };
  });

  // ---- Mendengar ----
  const lpq = listen.flatMap((p) => passageQs(p, 'L'));
  const lw = lv <= 2 ? 5 : 0;
  const ltf = Math.round((f.L - lpq.length - lw) / 2);
  const lsm = f.L - lpq.length - lw - ltf;
  // Choices that sound different, so only one matches what is heard.
  for (const w of vocab.splice(0, lw)) qs.push({ sec: 'L', type: 'lw', audio: w.h, w, ...choices(w, mix(levelWords(words, lv)), 3, (x) => plain(x.p), mix) });
  for (const s of take(ltf)) {
    const yes = rand() < 0.5;
    const other = trOthers(s)[0];
    qs.push({ sec: 'L', type: 'ltf', audio: s.zh, s, statement: yes || !other ? s.tr : other, opts: ['Benar', 'Salah'], answer: yes || !other ? 0 : 1 });
  }
  for (const s of take(lsm)) qs.push({ sec: 'L', type: 'lsm', audio: s.zh, s, ...choices(s.tr, trOthers(s), 4, (x) => x, mix) });
  qs.push(...lpq);

  // ---- Membaca ----
  const rpq = passages.slice(listen.length).flatMap((p) => passageQs(p, 'R')).slice(0, Math.min(15, Math.round(f.R * 0.4)));
  const rvoc = lv <= 2 ? 5 : 0;
  const rblank = Math.round((f.R - rpq.length - rvoc) / 2);
  const rsm = f.R - rpq.length - rvoc - rblank;
  for (const w of vocab.splice(0, rvoc)) qs.push({ sec: 'R', type: 'rvoc', w, ...choices(w.m, mix(levelWords(words, lv)).filter((x) => !alike(x, w)).map((x) => x.m), 4, (x) => String(x).toLowerCase(), mix) });
  // A gap needs a word of the word list (not a name) with others of the same length to choose from.
  // The gap goes on a word of this level if there is one, and on a word of two or more hanzi
  // rather than one (one-hanzi words such as 又/老 often fit a gap equally well).
  const gapOf = (s) => {
    if (s.gapPick !== undefined) return s.gapPick;
    const ok = s.words.map((t, k) => [t, k]).filter(([t]) => isWord(t) && below.has(t[0]));
    const cost = ([t]) => (lv - levelOfWord.get(t[0])) + ([...t[0]].length < 2 ? 2 : 0);
    const best = Math.min(...ok.map(cost));
    const top = ok.filter((x) => cost(x) === best);
    s.gapPick = top.length ? top[Math.floor(rand() * top.length)] : null;
    return s.gapPick;
  };
  // As in the HSK, gaps come in groups of up to 5 sentences that share one word bank: the group's
  // answers plus one extra word. Each word fits one sentence, which keeps a second right answer
  // rare (a random word list gives no such guarantee).
  const used = new Set();
  const gapped = take(rblank, (x) => { const g = gapOf(x); if (!g || used.has(g[0][0])) return false; used.add(g[0][0]); return true; });
  for (let g = 0; g < gapped.length; g += 5) {
    const group = gapped.slice(g, g + 5);
    const answers = group.map((x) => gapOf(x)[0][0]);
    const inGroup = new Set(group.flatMap((x) => x.words.map((t) => t[0])));
    const extra = mix([...below.values()]).find((x) => levelOfWord.get(x.h) === lv && [...x.h].length >= 2 && !inGroup.has(x.h) && !answers.includes(x.h));
    const bank = [...answers, ...(extra ? [extra.h] : [])].sort((x, y) => x.localeCompare(y, 'zh'));
    group.forEach((x, j) => qs.push({ sec: 'R', type: 'rblank', s: x, gap: gapOf(x)[1], group: g / 5, opts: bank, answer: bank.indexOf(answers[j]) }));
  }
  for (const s of take(rsm)) qs.push({ sec: 'R', type: 'rsm', s, ...choices(s.tr, trOthers(s), 4, (x) => x, mix) });
  qs.push(...rpq);

  // ---- Menulis ----
  if (f.W) {
    const order = lv >= 5 ? f.W : Math.ceil(f.W / 2);
    const long = (s) => s.words.filter(isWord).length >= (lv >= 5 ? 10 : 4);
    for (const s of take(order, long)) qs.push({ sec: 'W', type: 'wo', s, tiles: tilesFor(s.words, rand) });
    for (const s of take(f.W - order, (x) => gapOf(x))) {
      const [t, k] = gapOf(s);
      qs.push({ sec: 'W', type: 'wh', s, gap: k, pinyin: t[1], answer: t[0] });
    }
  }
  return { lv, min: f.min, qs };
}

/** Is answer `a` right for question `q`? Choice: an index; wo: the picked words; wh: typed hanzi. */
export function isRight(q, a) {
  if (a === undefined || a === null || a === '') return false;
  if (q.type === 'wo') return Array.isArray(a) && orderOk(a, q.s.words);
  if (q.type === 'wh') return hanziOnly(a) === q.answer;
  return a === q.answer;
}

/** Per-section and total scores: each section counts 100 points. */
export function gradeMock(mock, answers) {
  const secs = {};
  mock.qs.forEach((q, k) => {
    const s = secs[q.sec] || (secs[q.sec] = { right: 0, total: 0 });
    s.total++;
    if (isRight(q, answers[k])) s.right++;
  });
  let total = 0;
  for (const s of Object.values(secs)) { s.score = Math.round((s.right / s.total) * 100); total += s.score; }
  const max = Object.keys(secs).length * 100;
  return { secs, total, max, pass: total >= (max * PASS_PCT) / 100 };
}
