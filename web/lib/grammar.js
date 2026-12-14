// Grammar points (web/grammar.json, built by scripts/grammar.py) and the fill-in-the-gap quiz.
// An example is [zh, words, tr, keys, answer, wrong?]: words are [[word, pinyin], ...], keys the
// indexes of the words the quiz blanks out, answer those words joined by "…", wrong its own wrong
// options (else the point's x).

export const QUIZ_SIZE = 10;

/** The words of an example with each run of key words replaced by one gap: [[w, p] | { gap: true }]. */
export function gapWords(ex) {
  const [, words, , keys] = ex;
  const out = [];
  words.forEach((w, k) => {
    if (!keys.includes(k)) { out.push(w); return; }
    if (!out.length || !out[out.length - 1].gap) out.push({ gap: true });
  });
  return out;
}

/** The answer and three wrong options of an example, in random order. */
export function optionsFor(ex, point, rnd = Math.random) {
  const wrong = shuffle(ex[5] || point.x, rnd).filter((o) => o !== ex[4]).slice(0, 3);
  return shuffle([ex[4], ...wrong], rnd);
}

/**
 * A quiz round for level `lv`: at most `n` questions, one example per point as long as the
 * points last, each with its options. `only` (questions of an earlier round) replays those.
 */
export function buildQuiz(points, lv, n = QUIZ_SIZE, rnd = Math.random, only = null) {
  if (only) return only.map((q) => ({ ...q, opts: optionsFor(q.ex, q.p, rnd) }));
  const pts = shuffle(points.filter((p) => p.lv === lv && p.ex.length), rnd);
  const out = [];
  for (let round = 0; out.length < n && pts.length && round < 10; round++) {
    for (const p of pts) {
      if (out.length >= n) break;
      const left = p.ex.filter((ex) => !out.some((q) => q.ex === ex));
      if (!left.length) continue;
      const ex = left[Math.floor(rnd() * left.length)];
      out.push({ p, ex, opts: optionsFor(ex, p, rnd) });
    }
  }
  return out;
}

function shuffle(a, rnd) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
