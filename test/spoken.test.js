// The recorded voices of the dialogues: lib/spoken.js, and web/voice as scripts/voice.py makes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { FRAME, openPack, paceOf, recOf, spoken } from '../web/lib/spoken.js';
import { bare } from '../web/lib/follow.js';
import { linesOf, piecesOf, roleOf } from '../web/lib/lesson.js';

const web = new URL('../web/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, web)));
const file = (id) => { const b = readFileSync(new URL(`voice/${id}.bin`, web)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

/** A file as scripts/voice.py writes it, of lines [speaker, sentence, frames, marks]. */
function made(l) {
  const head = new TextEncoder().encode(JSON.stringify({ l }));
  const bytes = new Uint8Array(4 + head.length + l.reduce((n, x) => n + x[2], 0) * FRAME.bytes);
  new DataView(bytes.buffer).setUint32(0, head.length, true);
  bytes.set(head, 4);
  return { buf: bytes.buffer, start: 4 + head.length };
}
const { buf, start } = made([
  ['安妮', '你好！', 40, [0, 0]],
  ['大文', '你好！我叫大文，你呢？', 100, [0, 0, 3, 30, 4, 36, 5, 44, 8, 70, 9, 80]],
  ['大文', '你是老师吗？', 50, [0, 0, 1, 10, 2, 16, 4, 30]],
  ['安妮', '不是，我是学生。', 60, [0, 0, 1, 8, 3, 25, 4, 31, 5, 38]],
]);
const at = (cut) => [(cut.from - start) / FRAME.bytes, (cut.to - start) / FRAME.bytes];

test('a recording is found by who says it and what, whatever the punctuation', () => {
  const pack = openPack(buf);
  assert.equal(pack.lines.length, 4);
  assert.deepEqual(at(spoken(pack, '安妮', '你好！')), [0, 40]);
  assert.deepEqual(at(spoken(pack, '大文', '你是老师吗')), [140, 190]);
  const cut = spoken(pack, '安妮', '不是，我是学生。');
  assert.deepEqual(at(cut), [190, 250]);
  assert.deepEqual(cut.marks, [[0, 0], [1, 8], [3, 25], [4, 31], [5, 38]].map(([c, f]) => [c, (f * FRAME.ms) / 1000]));
  assert.equal(spoken(pack, '美子', '你好！'), null, 'someone else has not said it');
  assert.equal(spoken(pack, '安妮', '再见！'), null);
  assert.equal(spoken(pack, '安妮', ''), null);
});

test('several sentences said in one go, and a part of a sentence between two punctuation marks', () => {
  const pack = openPack(buf);
  const all = spoken(pack, '大文', '你好！我叫大文，你呢？你是老师吗？');
  assert.deepEqual(at(all), [40, 190]);
  assert.deepEqual(all.marks.slice(-4).map(([c]) => c), [11, 12, 13, 15]);
  assert.equal(all.marks.at(-1)[1], (130 * FRAME.ms) / 1000);
  assert.deepEqual(at(spoken(pack, '大文', '我叫大文')), [70, 110]);
  assert.deepEqual(spoken(pack, '大文', '我叫大文').marks.map(([c]) => c), [0, 1, 2]);
  assert.equal(spoken(pack, '大文', '叫大文'), null, 'not from the middle of a phrase');
  const quoted = made([['安妮', '“买”！我写：“卖”。', 60, [1, 0, 4, 20, 5, 26, 8, 40]]]);
  const cutOf = (zh) => { const cut = spoken(openPack(quoted.buf), '安妮', zh); return [(cut.from - quoted.start) / FRAME.bytes, (cut.to - quoted.start) / FRAME.bytes, cut.marks.length]; };
  assert.deepEqual([cutOf('“买”！我写：“卖”。'), cutOf('“买”！'), cutOf('我写'), cutOf('“卖”。')], [[0, 60, 4], [0, 20, 1], [20, 40, 2], [40, 60, 1]], 'a quotation mark first');
  assert.equal(spoken(pack, '安妮', '你好！不是，我是学生。'), null, 'not across what someone else says in between');
});

test('a file that did not arrive whole is refused', () => {
  assert.throws(() => openPack(buf.slice(0, buf.byteLength - 10)));
  assert.throws(() => openPack(new TextEncoder().encode('404: Not Found').buffer));
});

test('the speeds of Pengaturan: slower, but never so slow that a voice falls apart', () => {
  assert.equal(paceOf(1), 1);
  const paces = [0.5, 0.6, 0.8, 1].map(paceOf);
  assert.ok(paces.every((p, k) => p >= 0.7 && (!k || p > paces[k - 1])));
});

const index = read('voice.json');
const stories = read('readings.json').filter((p) => p.tx?.some((x) => x.by));
const roles = read('roles.json');
/** What is said in the chapter with the story `id`: [speaker, sentence, words]. */
const said = (id) => {
  const story = stories.find((p) => p.id === id);
  if (!story) return roles[`hsk${id.slice(1)}`].l.map(([zh, words, , hz]) => [hz, zh, words]);
  let n = 0;
  return story.tx.flatMap((x) => { const ps = story.ps.slice(n, n += x.p); return x.by ? ps.flatMap((para, k) => para.map(([zh, words]) => [x.by[k], zh, words])) : []; });
};

test('every dialogue of HSK 1-4 and every role play of HSK 5-6 has been recorded, and as it is written now', () => {
  const ids = [...stories.map((p) => p.id), ...Object.keys(roles).map((id) => `b${id.slice(3)}`)];
  assert.deepEqual(Object.keys(index).sort(), [...ids].sort());
  assert.deepEqual(readdirSync(new URL('voice/', web)).sort(), ids.map((id) => `${id}.bin`).sort());
  for (const id of ids) {
    const data = file(id);
    assert.equal(createHash('sha256').update(new Uint8Array(data)).digest('hex').slice(0, 8), index[id], id);
    const pack = openPack(data);
    assert.deepEqual(pack.lines.map((l) => [l.who, l.zh]), said(id).map(([hz, zh]) => [hz, zh]), `${id}: python3 scripts/voice.py baris`);
    const bytes = new Uint8Array(data);
    pack.lines.forEach((l, k) => {
      const where = `${id}: ${l.zh}`;
      // MPEG-2 layer III, 48 kbps, 24 kHz, mono: every frame has the same size.
      for (let f = 0; f < l.frames; f++) { const b = l.from + f * FRAME.bytes; assert.ok(bytes[b] === 0xff && (bytes[b + 1] & 0xfe) === 0xf2 && (bytes[b + 2] & 0xfc) === 0x64 && bytes[b + 3] >> 6 === 3, where); }
      const sec = (l.frames * FRAME.ms) / 1000; const hz = bare(l.zh).length;
      assert.ok(sec > 0.35 + hz * 0.09 && sec < 1.6 + hz * 0.62, `${where} ${sec} s`);
      // One mark for every word that is not punctuation, in order.
      const chars = l.marks.filter((_, i) => i % 2 === 0); const frames = l.marks.filter((_, i) => i % 2);
      let c = 0; const want = [];
      for (const [h] of said(id)[k][2]) { if (/[\p{L}\p{N}]/u.test(h)) want.push(c); c += h.length; }
      assert.deepEqual(chars, want, where);
      assert.ok(frames[0] === 0 && frames.every((f, i) => f < l.frames && (!i || f >= frames[i - 1])), where);
    });
  }
});

test('whatever a lesson, the reading screen or the listening screen lets a speaker say is found in the recordings', () => {
  for (const p of stories) {
    const pack = openPack(file(p.id));
    let n = 0;
    for (const x of p.tx) {
      const ps = p.ps.slice(n, n += x.p);
      if (x.by) ps.forEach((para, k) => { for (const zh of [para.map((s) => s[0]).join(''), ...para.map((s) => s[0])]) assert.ok(spoken(pack, x.by[k], zh), `${p.id} ${x.by[k]}: ${zh}`); });
    }
    const lines = linesOf(p);
    for (const l of [...lines, ...piecesOf(lines)]) if (l.voice) { assert.equal(l.rec, recOf(p.id, l.rec.split('|')[1])); assert.ok(spoken(pack, l.rec.split('|')[1], l.zh), `${p.id}: ${l.zh}`); }
  }
  for (const [id, role] of Object.entries(roles)) {
    const pack = openPack(file(`b${id.slice(3)}`));
    for (const l of roleOf(role, `b${id.slice(3)}`).part) assert.ok(spoken(pack, l.who.hz, l.zh), `${id}: ${l.zh}`);
  }
});
