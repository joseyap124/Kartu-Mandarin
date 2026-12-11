// Checking a typed meaning: case, punctuation and parenthesised notes are ignored, any one of
// the meanings separated by , ; or / is enough, and one typo is forgiven in longer words.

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
  return String(answer ?? '').split(/[,;/]/).map(normalize).filter(Boolean);
}

export function meaningMatches(typed, answer) {
  const t = normalize(typed);
  if (!t) return false;
  const options = [normalize(answer), ...meanings(answer)];
  return options.some((o) => o === t || (o.length >= 5 && levenshtein(o, t) <= 1));
}
