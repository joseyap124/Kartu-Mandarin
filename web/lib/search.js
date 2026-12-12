// Word search for the Cari screen: by hanzi, by pinyin (with or without tones, tone numbers
// allowed), or by Indonesian meaning. Pure, so it is tested in test/search.test.js.
import { numToMark } from './pinyin.js';

const strip = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
/** Pinyin without tones, spaces or apostrophes: "Nǐ hǎo" -> "nihao"; ü counts as u or v. */
export const plainPy = (s) => strip(String(s).toLowerCase().replace(/[ǖǘǚǜü]/g, 'v')).replace(/[\s'’\-·.,!?0-5]/g, '');
const tonedPy = (s) => numToMark(String(s).toLowerCase()).normalize('NFC').replace(/[\s'’\-·.,!?]/g, '');
const hasTone = (s) => /[0-5]|[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(s);
const level = (w) => Number(/^hsk(\d)/.exec(w.deck || '')?.[1] || 9);

/**
 * words: [{ h, p, m, deck }]. Returns the best matches first: exact before prefix before
 * "contains", lower HSK levels first among equals.
 */
export function searchWords(words, query, limit = 60) {
  const q = String(query || '').trim();
  if (!q) return [];
  const han = /\p{Script=Han}/u.test(q);
  const ql = strip(q.toLowerCase());
  const qp = plainPy(q);
  const qt = hasTone(q) ? tonedPy(q) : '';
  const pyOk = /^[a-zü:\s'’0-5āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/i.test(q) && qp.length > 0;
  const hits = [];
  for (const w of words) {
    let score = Infinity;
    if (han) {
      if (w.h === q) score = 0; else if (w.h.startsWith(q)) score = 1; else if (w.h.includes(q)) score = 2;
    } else {
      if (pyOk && (!qt || tonedPy(w.p).startsWith(qt))) {
        const wp = plainPy(w.p);
        if (wp === qp) score = qt && tonedPy(w.p) === qt ? 0 : 0.5;
        else if (wp.startsWith(qp)) score = 2;
      }
      const m = strip(String(w.m).toLowerCase());
      const parts = m.split(/\s*[,;()]\s*/).map((x) => x.trim()).filter(Boolean);
      if (m === ql) score = Math.min(score, 0.25);
      else if (parts.includes(ql)) score = Math.min(score, 0.5);
      else if (parts.some((x) => x.startsWith(ql))) score = Math.min(score, 1.5);
      else if (ql.length > 2 && new RegExp(`\\b${ql.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(m)) score = Math.min(score, 3);
    }
    if (score < Infinity) hits.push([score, level(w), [...w.h].length, w]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return hits.slice(0, limit).map((x) => x[3]);
}

/** Words (other than the word itself) that contain this hanzi, easiest level first. */
export function wordsWithChar(words, ch, self = '', limit = 24) {
  const seen = new Set();
  return words
    .filter((w) => w.h !== self && w.h.includes(ch) && !seen.has(w.h) && seen.add(w.h))
    .sort((a, b) => level(a) - level(b) || [...a.h].length - [...b.h].length)
    .slice(0, limit);
}

/** HSK level label from a set id like "hsk3-05", or ''. */
export const levelOf = (deck) => (/^hsk(\d)/.exec(deck || '') ? `HSK ${/^hsk(\d)/.exec(deck)[1]}` : '');
