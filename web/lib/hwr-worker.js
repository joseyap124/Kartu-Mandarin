// Runs handwriting lookup (hwr.js) off the main thread, so drawing never stutters on slow phones.
// Messages in: { id, load: true }, { id, strokes } or { id, has: ch }. Out: { id, ok } or { id, chars }
// (for has: ok is whether the character has a template).
import { parseTemplates, recognize } from './hwr.js';

let templates = null; let known = null;
const ready = fetch(new URL('../hwr.txt', import.meta.url))
  .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
  .then((t) => { templates = parseTemplates(t); });

self.onmessage = async (e) => {
  const { id, strokes, has } = e.data;
  try {
    await ready;
    if (has) { known ||= new Set(templates.map((t) => t.ch)); self.postMessage({ id, ok: known.has(has) }); return; }
    self.postMessage(strokes ? { id, chars: recognize(templates, strokes) } : { id, ok: true });
  } catch (err) {
    self.postMessage({ id, ok: false, chars: null });
  }
};
