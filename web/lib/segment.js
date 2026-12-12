// Splits a Chinese sentence into words by forward longest match against a dictionary.
// Runs of non-Han text (punctuation, digits, Latin) are kept as plain pieces.

/** @returns {{text: string, word: boolean}[]} word=true when the piece is in the dictionary. */
export function segment(text, has, maxLen = 6) {
  const chars = [...String(text)];
  const out = [];
  const isHan = (ch) => /\p{Script=Han}/u.test(ch);
  let i = 0;
  while (i < chars.length) {
    if (!isHan(chars[i])) {
      let j = i;
      while (j < chars.length && !isHan(chars[j])) j++;
      out.push({ text: chars.slice(i, j).join(''), word: false });
      i = j;
      continue;
    }
    let len = Math.min(maxLen, chars.length - i);
    for (; len > 1; len--) {
      const w = chars.slice(i, i + len);
      if (w.every(isHan) && has(w.join(''))) break;
    }
    const w = chars.slice(i, i + len).join('');
    out.push({ text: w, word: has(w) });
    i += len;
  }
  return out;
}
