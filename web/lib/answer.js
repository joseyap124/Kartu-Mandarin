// Meanings: checking a typed one, and telling whether two words mean the same, so that a question never
// has two right answers. Case, punctuation and notes in parentheses are ignored in a typed answer, any one
// of the meanings separated by , ; or / is enough, and one typo is forgiven in longer words.
import { ALSO } from './also.js';
import { idRoots } from './search.js';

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
/** The same, and at a slash too, as the dictionary parts them. */
export const partsOf = (m) => splitMeaning(m).flatMap((x) => x.split(/\/(?![^(]*\))/));

/** Words that leave a meaning as it is: "jatuh sakit" is sakit, "pagi hari" is pagi, "daerah utara" is utara. */
const LIGHT = new Set(`di ke dari pada dalam dengan untuk oleh yang akan sebagai secara si para kaum orang seseorang sesuatu suatu sebuah seorang
sangat amat sekali saja juga pun semua banyak kali telah sudah sedang saling dapat menjadi jatuh memberi melakukan merasa tampak berada digunakan
hal hari daerah sebelah bagian tingkat tahap kondisi jumlah permukaan warna rasa benda kaki`.split(/\s/));
/** The words of a meaning, each with its roots; "anak-anak" counts as anak. */
const wordsOf = (text) => [...new Set(text.replace(/(\p{L}+)-\1(?!\p{L})/gu, '$1').split(/[ -]/).filter(Boolean))]
  .map((w) => ({ light: LIGHT.has(w), roots: new Set([w, ...(w.length >= 4 ? [...idRoots(w)].filter((r) => r.length >= 4) : [])]) }));
const meet = (a, b) => { for (const k of a) if (b.has(k)) return true; return false; };

/** The parts of a meaning with their notes, for comparing. Kept, because quizzes ask again and again. */
const kept = new Map();
function senses(m) {
  const key = String(m ?? '');
  let list = kept.get(key);
  if (!list) {
    list = partsOf(key).map((x) => {
      const note = normalize((x.match(NOTE) || []).join(' ').replace(/[()]/g, ' '));
      const text = normalize(x);
      const words = wordsOf(text);
      return { text: text || note, note: text ? note : '', words, roots: new Set(words.flatMap((w) => [...w.roots])) };
    }).filter((x) => x.text);
    kept.set(key, list);
  }
  return list;
}
/** Whether two parts say the same: a word in common, and what only one of them has is light. */
function sameSense(x, y) {
  const told = x.note && y.note && x.note !== y.note; // apart by their notes: naik (ke sana), naik (ke sini)
  if (x.text === y.text) return !told;
  if (!meet(x.roots, y.roots)) return false;
  if (x.words.length === 1 && y.words.length === 1) return true;
  const covered = (a, b) => a.words.every((w) => w.light || meet(w.roots, b.roots));
  return !told && covered(x, y) && covered(y, x);
}
/** The meanings on the cards: whether two words share one (看 and 见 "melihat", 病 "sakit" and 生病 "jatuh sakit"). */
export const shareMeaning = (a, b) => senses(a.m).some((x) => senses(b.m).some((y) => sameSense(x, y)));

/** What else a word can mean according to the dictionary, as far as a card of another word says so (also.js). */
let more = null;
function alsoMeans(h, m) {
  if (!more) more = new Map(ALSO.split('\n').map((l) => { const at = l.indexOf(' '); return [l.slice(0, at), new Set(l.slice(at + 1).split('/'))]; }));
  const list = more.get(h);
  return Boolean(list) && senses(m).some((x) => list.has(x.text));
}
/**
 * Whether a question cannot tell two words apart: the same hanzi, a meaning in common, or one that also
 * fits the other word (却 "tetapi, malah" and 然而 "namun"). 他 "dia (laki-laki)" and 她 "dia (perempuan)"
 * can be told apart, and so can 空气 "udara" and 气温 "suhu udara".
 */
export function alike(a, b) {
  return a.h === b.h || alsoMeans(a.h, b.m) || alsoMeans(b.h, a.m) || shareMeaning(a, b);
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
