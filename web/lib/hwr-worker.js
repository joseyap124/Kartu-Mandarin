// Runs handwriting lookup (hwr.js) off the main thread, so drawing never stutters on slow phones.
// Messages in: { id, load: true }, { id, strokes } or { id, has: ch }. Out: { id, ok } or { id, chars }
// (for has: ok is whether the character has a template). With { strokes, check: ch } the answer
// also carries check: how the drawing of ch was written (strokeCheck in hwr.js).
import { parseTemplates, recognize, strokeCheck } from './hwr.js';

let templates = null; let known = null;
const ready = fetch(new URL('../hwr.txt', import.meta.url))
  .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
  .then((t) => { templates = parseTemplates(t); });

self.onmessage = async (e) => {
  const { id, strokes, has, check } = e.data;
  try {
    await ready;
    if (has) { known ||= new Set(templates.map((t) => t.ch)); self.postMessage({ id, ok: known.has(has) }); return; }
    if (strokes && check) { self.postMessage({ id, chars: recognize(templates, strokes), check: strokeCheck(templates, strokes, check) }); return; }
    self.postMessage(strokes ? { id, chars: recognize(templates, strokes) } : { id, ok: true });
  } catch (err) {
    self.postMessage({ id, ok: false, chars: null });
  }
};
