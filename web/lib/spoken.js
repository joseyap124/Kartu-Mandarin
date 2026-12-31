// The recorded voices of the dialogues: one file for each chapter, web/voice/<chapter>.bin, made by scripts/voice.py.
// Such a file is four bytes with the length of its header, the header, and the recordings one after the other. The header
// is JSON, { l: [[speaker, sentence, frames, [character, frame, …]], …] }: at which frame of the recording the voice
// comes to which character. The recordings are MP3 of a constant rate whose frames do not lean on each other, so any
// stretch of one can be cut out and played by itself.
import { bare } from './follow.js';

export const FRAME = { ms: 24, bytes: 144 };

/** The lines of the file `buf` (an ArrayBuffer): { buf, lines: [{ who, zh, frames, marks, from }] }. Throws when it is not whole. */
export function openPack(buf) {
  const size = new DataView(buf).getUint32(0, true);
  const { l } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size)));
  let at = 4 + size;
  const lines = l.map(([who, zh, frames, marks]) => { const from = at; at += frames * FRAME.bytes; return { who, zh, frames, marks, from }; });
  if (at !== buf.byteLength) throw new Error('voice');
  return { buf, lines };
}

/** Where the recording of what `who` says in the chapter `id` is to be found, as one text for a data attribute. */
export const recOf = (id, who) => `${id}|${who}`;

const STOP = /[，。！？；：、…]/;
/**
 * Where `who` says `zh`, which is a line, a part of one between two punctuation marks, or several lines on end: { from, to,
 * marks }, the bytes in the file and [character of `zh`, seconds from the start] of its words. null when that was not recorded.
 */
export function spoken({ lines }, who, zh) {
  const want = bare(zh);
  if (!want) return null;
  // What this speaker says in one go is one stretch of the file.
  const turns = [];
  lines.forEach((l, k) => { if (l.who === who) { if (k && lines[k - 1].who === who) turns[turns.length - 1].push(l); else turns.push([l]); } });
  let part = null;
  for (const turn of turns) {
    const text = turn.map((l) => l.zh).join('');
    if (!bare(text).includes(want)) continue;
    const beats = new Map(); // character of the turn → frame
    const ends = [];
    let c = 0; let f = 0;
    for (const l of turn) {
      for (let i = 0; i < l.marks.length; i += 2) beats.set(c + l.marks[i], f + (l.marks[i] ? l.marks[i + 1] : 0));
      for (let i = 0; i < l.zh.length; i++) if (!i || (STOP.test(l.zh[i - 1]) && !STOP.test(l.zh[i]))) ends.push(c + i);
      c += l.zh.length; f += l.frames;
    }
    ends.push(c); beats.set(c, f);
    // A quotation mark has no frame of its own: the word after it has.
    const beat = (x) => { while (x < c && !bare(text[x])) x++; return beats.get(x); };
    for (const a of ends) for (const b of ends) {
      if (b <= a || bare(text.slice(a, b)) !== want || beat(a) === undefined || beat(b) === undefined) continue;
      const begin = beat(a);
      // Counted without punctuation: `zh` may have other marks than the line.
      const place = (n) => { let seen = 0; for (let k = 0; k < zh.length; k++) if (bare(zh[k]) && seen++ === n) return k; return zh.length; };
      const cut = {
        from: turn[0].from + begin * FRAME.bytes, to: turn[0].from + beat(b) * FRAME.bytes,
        marks: [...beats].filter(([x]) => x >= a && x < b).map(([x, y]) => [place(bare(text.slice(a, x)).length), ((y - begin) * FRAME.ms) / 1000]),
      };
      if (turn.some((l) => bare(l.zh) === want)) return cut; // a whole line rather than a part of an earlier one
      part ||= cut;
    }
  }
  return part;
}

/** How fast a recording is played for Pengaturan → Kecepatan: as it was spoken at 1 (Normal), a little slower at 0.8 (Sedang) and 0.6 (Lambat). */
export const paceOf = (rate) => Math.min(1.2, (1 + rate) / 2);
