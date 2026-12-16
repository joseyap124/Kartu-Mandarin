// Runs handwriting lookup (hwr.js) off the main thread, so drawing never stutters on slow phones.
// Messages in: { id, load: true } or { id, strokes }. Out: { id, ok } or { id, chars }.
import { parseTemplates, recognize } from './hwr.js';

let templates = null;
const ready = fetch(new URL('../hwr.txt', import.meta.url))
  .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
  .then((t) => { templates = parseTemplates(t); });

self.onmessage = async (e) => {
  const { id, strokes } = e.data;
  try {
    await ready;
    self.postMessage(strokes ? { id, chars: recognize(templates, strokes) } : { id, ok: true });
  } catch (err) {
    self.postMessage({ id, ok: false, chars: null });
  }
};
