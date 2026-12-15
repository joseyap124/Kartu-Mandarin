// Text shared into the app from another app (Android "Bagikan", or the installed web app's share
// target). Pure, tested in test/share.test.js.

const HAN = /\p{Script=Han}/u;
const hanCount = (t) => [...t].filter((c) => HAN.test(c)).length;
// Links say nothing to a learner; blank runs are squeezed.
const tidy = (t) => String(t ?? '').replace(/https?:\/\/\S+/g, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();

/**
 * The text and a title from what was shared. A browser shares the page title as the subject and the
 * link as the text: then the title is the text. A subject in hanzi that is not the start of the
 * text becomes the title.
 */
export function cleanShared(text, subject = '') {
  const body = tidy(text);
  const sub = tidy(subject).replace(/\s+/g, ' ');
  if (!HAN.test(body)) return { text: HAN.test(sub) ? sub : body, title: '' };
  return { text: body, title: HAN.test(sub) && !body.startsWith(sub) ? sub.slice(0, 80) : '' };
}

/**
 * Where shared text goes: 'word' (a word or short phrase: Cari Kata), 'read' (anything longer: a new
 * reading, with pinyin and a tap-to-look-up dictionary) or 'none' (no hanzi).
 */
export function shareKind(text) {
  const t = String(text ?? '').trim();
  const n = hanCount(t);
  if (!n) return 'none';
  return n <= 8 && !/[\s，。！？、；：,.!?;:“”"「」]/u.test(t) ? 'word' : 'read';
}
