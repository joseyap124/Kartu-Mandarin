// Grammar points (web/grammar.json, built by scripts/grammar.py) and their questions.
// An example is [zh, words, tr, keys, answer, options]: words are [[word, pinyin], ...], keys the
// indexes of the words the question blanks out, answer those words joined by "…", options four word
// lists with the right one first (["…", ""] between the parts of a pattern such as 太…了).

export const QUIZ_SIZE = 10;

/** The words of an example with each run of key words replaced by one gap: [[w, p] | { gap: [[w, p]] }]. */
export function gapWords(ex) {
  const [, words, , keys] = ex;
  const out = [];
  words.forEach((w, k) => {
    if (!keys.includes(k)) { out.push(w); return; }
    const last = out[out.length - 1];
    if (last?.gap) last.gap.push(w); else out.push({ gap: [w] });
  });
  return out;
}

/** The options of an example in random order and the number of the right one: { opts, a }. */
export function optionsFor(ex, rnd = Math.random) {
  const order = shuffle([0, 1, 2, 3], rnd);
  return { opts: order.map((k) => ex[5][k]), a: order.indexOf(0) };
}

/** True when the question is the order of the words: its options are whole sentences and it has no gap. */
export const isOrder = (ex) => ex[5][0].map((w) => w[0]).join('') === ex[0];

/** True when the options fit side by side in two columns, also on a narrow phone. */
export const isShort = (opts) => opts.every((o) => o.reduce((n, [w]) => n + w.length, 0) <= 5);

/**
 * A quiz round for level `lv`: at most `n` questions, one example per point as long as the
 * points last, each with its options. `only` (questions of an earlier round) replays those.
 */
export function buildQuiz(points, lv, n = QUIZ_SIZE, rnd = Math.random, only = null) {
  if (only) return only.map((q) => ({ ...q, ...optionsFor(q.ex, rnd) }));
  const pts = shuffle(points.filter((p) => p.lv === lv && p.ex.length), rnd);
  const out = [];
  for (let round = 0; out.length < n && pts.length && round < 10; round++) {
    for (const p of pts) {
      if (out.length >= n) break;
      const left = p.ex.filter((ex) => !out.some((q) => q.ex === ex));
      if (!left.length) continue;
      const ex = left[Math.floor(rnd() * left.length)];
      out.push({ p, ex, ...optionsFor(ex, rnd) });
    }
  }
  return out;
}

function shuffle(a, rnd) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
