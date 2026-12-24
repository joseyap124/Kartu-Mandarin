// Shows what is being said: the button of a sound sends waves while it plays, and the words of a sentence light up
// one after the other. app.js tells it with three events: `kartu:say` ({ h, sentence, from: the button pressed }),
// `kartu:word` ({ at, to }: which characters of the sentence the voice is at) and `kartu:said` (the last sound is
// over). A voice that does not tell where it is (some on the web) lights up nothing.

/** What two spellings of a sentence have in common: its hanzi, letters and digits. */
export const bare = (t) => String(t).replace(/[^\p{L}\p{N}]/gu, '');

/**
 * The places where the words `texts`, one after the other, make up the sentence `said`, each as [number of its
 * first word, [[from, to], …] of its words in the bare sentence]. A place begins and ends with whole words.
 */
export function placesOf(texts, said) {
  const want = bare(said);
  if (!want) return [];
  const begins = new Map(); const ends = [0]; let all = '';
  texts.forEach((t, k) => { const x = bare(t); if (x) begins.set(all.length, k); all += x; ends.push(all.length); });
  const out = [];
  for (let i = all.indexOf(want); i >= 0; i = all.indexOf(want, i + 1)) {
    if (!begins.has(i) || !ends.includes(i + want.length)) continue;
    const spans = [];
    for (let k = begins.get(i); ends[k] < i + want.length; k++) spans.push([ends[k] - i, ends[k + 1] - i]);
    out.push([begins.get(i), spans]);
  }
  return out;
}

/** The numbers of the words of a place that lie at characters `at` to `to` of the sentence `said`. */
export function wordsAt(spans, said, at, to) {
  const a = bare(said.slice(0, at)).length; const b = a + Math.max(1, bare(said.slice(at, to)).length);
  return spans.flatMap(([x, y], k) => (x < b && y > a ? [k] : []));
}

/** The text of an element without the pinyin above it, simplified when it is shown in traditional hanzi. */
const textOf = (n) => (n.nodeType === 3 ? n.data : n.nodeName === 'RT' ? '' : n.dataset?.w || n.dataset?.z || [...n.childNodes].map(textOf).join(''));

/** Starts showing it for what is on the screen in `root`. */
export function watchSound(root) {
  let button = null; let said = ''; let words = null; let lit = [];
  const dark = () => { lit.forEach((el) => el.classList.remove('lit')); lit = []; };
  const over = () => { button?.classList.remove('sounding'); button = null; said = ''; words = null; dark(); };
  /** The words on the screen that hold the sentence: beside the button pressed, else in the answer sheet, else in sight. */
  const find = () => {
    // Options still to choose from never light up: that would give the answer away.
    const units = [...root.querySelectorAll('.w, ruby, .u')].filter((el) => !(el.nodeName === 'RUBY' && el.closest('.w')) && !el.closest('.opt:not(:disabled), .bank'));
    const places = placesOf(units.map(textOf), said).map(([first, spans]) => ({ spans, els: units.slice(first, first + spans.length) }));
    if (places.length < 2) return places[0] || null;
    const y = (el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; };
    const near = button ? y(button) : null;
    const far = ({ els }) => (near === null ? (els[0].closest('#fb') ? -1 : 0) + Math.abs(Math.min(0, y(els[0]))) + Math.max(0, y(els[0]) - innerHeight) : Math.abs(y(els[0]) - near));
    return places.sort((a, b) => far(a) - far(b))[0];
  };
  document.addEventListener('kartu:say', ({ detail }) => {
    over();
    const h = detail.h || '';
    button = detail.from || root.querySelector('#play') || [...root.querySelectorAll('#stage .prompt [data-say], #stage .face [data-say]')].find((el) => el.dataset.say === h) || null;
    button?.classList.add('sounding');
    if (detail.sentence) said = h;
  });
  document.addEventListener('kartu:word', ({ detail: { at, to } }) => {
    if (!said) return;
    // Looked for again when the screen was drawn anew since the last word.
    if (!words || !words.els[0].isConnected) words = find();
    dark();
    if (!words) return;
    lit = wordsAt(words.spans, said, at, to).map((k) => words.els[k]);
    lit.forEach((el) => el.classList.add('lit'));
  });
  document.addEventListener('kartu:said', over);
}
