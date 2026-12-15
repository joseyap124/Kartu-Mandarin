// Traditional hanzi, from web/trad.json (built from CC-CEDICT by scripts/trad.js). Pure, tested in
// test/trad.test.js. Forms follow CC-CEDICT, which mostly writes the Taiwan standard (這裡, not
// Hong Kong's 這裏).

import { sylKeys, sameReading } from './audio.js';

/**
 * The traditional form of word `h` read as `p`, or '' when it is the same as `h` or not certain.
 * Words of the app's word list (`known`) are looked up whole: a reading whose form depends on the
 * meaning (干 gān: 乾 "dry" or 干 "concern") gives ''. Other words (the user's own cards) are
 * converted hanzi by hanzi, but only when no hanzi has more than one traditional form.
 */
export function tradOf(data, h, p = '', known = false) {
  if (!data || !h) return '';
  const word = String(h).trim();
  const entry = data.w?.[word];
  if (typeof entry === 'string') return entry;
  if (entry) {
    const keys = sylKeys(p);
    const hit = Object.entries(entry).find(([k]) => sameReading(k.split(' '), keys));
    return hit && hit[1] !== word ? hit[1] : '';
  }
  if (known) return '';
  let out = '';
  for (const ch of word) {
    if (data.amb?.includes(ch)) return '';
    out += data.c?.[ch] || ch;
  }
  return out === word ? '' : out;
}

/** Traditional hanzi in `text` turned simplified, so a search typed in 學習 finds 学习. */
export function toSimplified(data, text) {
  if (!data) return text;
  if (!data.rev) {
    const rev = {};
    for (const [s, t] of Object.entries(data.c || {})) rev[t] ||= s;
    for (const [s, v] of Object.entries(data.w || {})) {
      for (const t of typeof v === 'string' ? [v] : Object.values(v)) {
        const sc = [...s]; const tc = [...t];
        if (sc.length === tc.length) tc.forEach((ch, i) => { if (ch !== sc[i]) rev[ch] ||= sc[i]; });
      }
    }
    data.rev = rev;
  }
  return [...String(text ?? '')].map((ch) => data.rev[ch] || ch).join('');
}
