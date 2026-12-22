// Meanings: checking a typed one, and telling whether two words mean the same, so that a question never
// has two right answers. Case, punctuation and notes in parentheses are ignored in a typed answer, any one
// of the meanings separated by , ; or / is enough, and one typo is forgiven in longer words.
import { idRoots, sharesRoot } from './search.js';

const NOTE = /\([^)]*\)/g;
export function normalize(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

export function meanings(answer) {
  const s = String(answer ?? '');
  // 了 "(partikel: sudah, telah)" is nothing but a note, so what stands in it counts.
  const text = normalize(s) ? s.replace(NOTE, ' ') : s.replace(/[():]/g, ',');
  return text.split(/[,;/]/).map(normalize).filter(Boolean);
}

/**
 * `known(word)` tells whether a word is used in the meanings of the dictionary. A slip that makes another
 * word is a different answer: "benar" does not pass for "besar", nor "malam" for "malas".
 */
export function meaningMatches(typed, answer, known = () => false) {
  const t = normalize(typed);
  if (!t) return false;
  const options = [normalize(answer), ...meanings(answer)].filter(Boolean);
  if (options.includes(t)) return true;
  return options.some((o) => {
    if (o.length < 5 || levenshtein(o, t) > 1) return false;
    const asked = o.split(' ');
    return !t.split(' ').some((w) => !asked.includes(w) && known(w));
  });
}
/** Every word in these meanings, for `known` above. */
export function meaningWords(words) {
  const out = new Set();
  for (const w of words) for (const x of normalize(String(w.m ?? '').replace(/[()]/g, ' ')).split(' ')) if (x) out.add(x);
  return out;
}

/** A meaning as shown, in its parts; a comma inside a note does not end one: "memperhatikan", "mengikuti (berita, akun)". */
export const splitMeaning = (m) => String(m ?? '').split(/\s*[,;]\s*(?![^(]*\))/).map((x) => x.trim()).filter(Boolean);

/** The parts of a meaning with their notes, for comparing. Kept, because quizzes ask again and again. */
const kept = new Map();
function senses(m) {
  const key = String(m ?? '');
  let list = kept.get(key);
  if (!list) {
    list = splitMeaning(key).flatMap((x) => x.split(/\/(?![^(]*\))/)).map((x) => {
      const note = normalize((x.match(NOTE) || []).join(' ').replace(/[()]/g, ' '));
      const text = normalize(x);
      return text ? { text, note, roots: /^\p{L}{4,}$/u.test(text) ? idRoots(text) : null } : { text: note, note: '', roots: null };
    }).filter((x) => x.text);
    kept.set(key, list);
  }
  return list;
}
const sameSense = (x, y) => (x.text === y.text ? !x.note || !y.note || x.note === y.note : Boolean(x.roots && y.roots && sharesRoot(x.roots, y.roots)));
/**
 * Whether a question cannot tell two words apart: the same hanzi, or a meaning in common (看 and 见
 * "melihat", 等 "menunggu" and "tunggu"). 他 "dia (laki-laki)" and 她 "dia (perempuan)" can be told apart.
 */
export function alike(a, b) {
  return a.h === b.h || senses(a.m).some((x) => senses(b.m).some((y) => sameSense(x, y)));
}

const mixed = (list, rand) => list.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
/** `c` and up to `n - 1` other cards to choose from, shown by `field`; only `c` is right. */
export function cardChoices(c, cards, field, n = 4, rand = Math.random) {
  const out = [c];
  const rest = mixed(cards.filter((o) => o.id !== c.id && !alike(o, c)), rand);
  // First those that also differ from each other; two with the same meaning only if the set has no more.
  for (const strict of [true, false]) {
    for (const o of rest) {
      if (out.length === n) break;
      if (!out.some((x) => x[field] === o[field] || (strict && alike(x, o)))) out.push(o);
    }
  }
  return mixed(out, rand);
}
/** Up to `n` cards of which no two can be taken for each other. */
export function apart(cards, n, rand = Math.random) {
  const out = [];
  for (const c of mixed(cards, rand)) {
    if (out.length === n) break;
    if (!out.some((x) => alike(x, c))) out.push(c);
  }
  return out;
}
