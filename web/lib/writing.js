// The screens of the Pinyin and Hanzi lessons of a chapter (web/writing.json, built by scripts/tulis.py): a syllable taken
// apart, the tones, tables of sounds, what is said otherwise than written; strokes and their order, radicals, hanzi that
// look alike or are read in two ways. Like lib/play.js each is SCREEN.name(q, x) in app.js and draws itself in #stage.
// Strokes come from web/hanzi/<hex>.json; the lesson has loaded those it needs into x.glyphs.
import { shake } from './motion.js';
import { picture } from './places.js';

const LINES = [14, 30, 46, 62, 78]; // the five levels of the voice, the highest first
const TONE = { 1: 'M22 14H138', 2: 'M22 46L138 14', 3: 'M22 62C44 82 70 82 86 76S122 48 138 30', 4: 'M22 14L138 78', 6: 'M22 62L138 78' };
const LIGHT = { 1: 62, 2: 46, 3: 30, 4: 78 }; // how high a light syllable is after each tone
const NAME = { 1: '1 (datar)', 2: '2 (naik)', 3: '3 (rendah, lalu naik)', 4: '4 (turun)', 5: 'ringan', 6: '3 (tetap rendah)' };
/** The melody of a tone: 1–4, 5 a light syllable (its height depends on the tone `before`), 6 a third tone that does not rise again. */
export const contour = (n, { grid = true, run = false, before = 1 } = {}) => `<svg class="wr-tone t${n === 6 ? 3 : n}${run ? ' run' : ''}" viewBox="0 4 160 84" aria-hidden="true">${grid ? LINES.map((y) => `<line x1="0" x2="160" y1="${y}" y2="${y}"/>`).join('') : ''}<path d="${TONE[n] || `M66 ${LIGHT[before]}h28`}" pathLength="1"/></svg>`;

/** The syllable with its tone mark: over a or e, the o of ou, else the last vowel. */
export function marked(start, end, n) {
  const at = /[ae]/.test(end) ? end.search(/[ae]/) : end.includes('ou') ? 0 : Math.max(...[...'iouü'].map((c) => end.lastIndexOf(c)));
  return `${start}${end.slice(0, at + 1)}${['', '\u0304', '\u0301', '\u030C', '\u0300'][n]}${end.slice(at + 1)}`.normalize('NFC');
}

let nextId = 0;
/**
 * A hanzi drawn from its strokes `d`. `tone(i)`: the class of stroke i ('' = not drawn), `write`: the stroke being written,
 * `tap`: strokes that can be tapped, `only`: just these strokes, in the middle of their own square (a radical).
 */
export function glyph(d, tone = () => 'ink', { write = -1, tap = false, only = null, dark = false } = {}) {
  const id = `wr${++nextId}`;
  const line = (m) => `M${m.map((p) => p.join(' ')).join('L')}`;
  let box = '0 0 1024 1024';
  if (only) {
    const pts = only.flatMap((i) => d.medians[i]); const xs = pts.map((p) => p[0]); const ys = pts.map((p) => 900 - p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const s = Math.max(x1 - x0, y1 - y0) + 200;
    box = `${(x0 + x1 - s) / 2} ${(y0 + y1 - s) / 2} ${s} ${s}`;
  }
  return `<svg class="wr-z" viewBox="${box}" aria-hidden="true"><g transform="translate(0 900) scale(1 -1)">${d.strokes.map((s, i) => { const k = only && !only.includes(i) ? '' : tone(i); return k ? `<path class="${k}" d="${s}"/>` : ''; }).join('')}
    ${write >= 0 ? `<clipPath id="${id}"><path d="${d.strokes[write]}"/></clipPath><g clip-path="url(#${id})"><path class="brush${dark ? ' dark' : ''}" pathLength="1" stroke-dasharray="1 1.4" d="${line(d.medians[write])}"/></g>` : ''}
    ${tap ? d.medians.map((m, i) => `<path class="tap" data-i="${i}" tabindex="0" role="button" aria-label="Goresan" d="${line(m)}"/>`).join('') : ''}</g></svg>`;
}

export function writing(h) {
  const { $, $$, esc, zh, icon, say, sayKey } = h;
  /** A sentence whose words are not to be tapped one by one. */
  const still = (words) => h.readWords(words, { showPy: true, tint: true }).replace(/<button type="button" class="w"[^>]*>/g, '<span class="w0">').replace(/<\/button>/g, '</span>');
  const stage = () => $('#stage');
  const han = (t, cls = '') => `<span class="hz${cls && ` ${cls}`}" lang="zh-CN">${esc(t)}</span>`;
  /** A text with its words in hanzi shown as such. In a lesson about hanzi (`plain`) they stay simplified: its strokes are. */
  const mix = (t, plain = false) => (plain ? esc(t).replace(/…*[\p{Script=Han}][\p{Script=Han}…]*/gu, (m) => `<span class="hz" lang="zh-CN">${m}</span>`) : h.mixHz(t));
  const head = (title, note = '') => `<div class="wr-head"><h2>${mix(title, true)}</h2>${note ? `<p>${mix(note, true)}</p>` : ''}</div>`;
  /** A screen that teaches: its button is there from the start. */
  const foot = '<div id="fb" class="still"><div class="row"><button type="button" class="btn primary grow" id="cont">Lanjut</button></div></div>';
  const teach = (x, html) => { stage().innerHTML = `<div class="q wr teach">${html}</div>${foot}`; $('#cont').addEventListener('click', x.next); };
  const play = `<button type="button" class="l-play small" id="play" aria-label="Putar lagi">${icon('sound')}</button>`;
  const ans = (t, plain) => `<span class="ans">${mix(t, plain)}</span>`;
  const mixed = (q) => { const order = h.shuffle(q.o.map((_, i) => i)); return { o: order.map((i) => q.o[i]), a: order.indexOf(q.a) }; };
  /** Several contours in a row: the melody of a word. */
  const melody = (tones, opt = {}) => `<span class="wr-mel" role="img" aria-label="nada ${tones.map((n) => NAME[n]).join(', lalu nada ')}">${tones.map((n, i) => contour(n, { ...opt, before: tones[i - 1] })).join('')}</span>`;
  const pressed = (sel, b) => $$(sel).forEach((o) => o.classList.toggle('on', o === b));
  const on = (sel, f) => $$(sel).forEach((b) => b.addEventListener('click', () => f(b)));

  /** Writes the strokes of hanzi `d` one after the other into `el`. */
  function writeOut(el, d, gap = 560) {
    clearTimeout(el.later);
    let k = 0;
    const step = () => {
      if (!el.isConnected) return;
      el.innerHTML = k < d.strokes.length ? glyph(d, (i) => (i < k ? 'ink' : 'dim'), { write: k, dark: true }) : glyph(d);
      if (k++ < d.strokes.length) el.later = setTimeout(step, gap);
    };
    step();
  }
  const box = (html, id = '') => `<div class="wr-box"${id ? ` id="${id}"` : ''}>${html}</div>`;
  const inRed = (list) => (i) => (list.includes(i) ? 'red' : 'ink');

  return {
    /* ---------- pinyin ---------- */

    /** A syllable taken apart: how it begins, how it ends, its tone. */
    suku({ list }, x) {
      const draw = (k) => {
        const [w, a, b, n, p, ka, kb, m, key] = list[k];
        teach(x, `${head('Satu hanzi, satu suku kata', 'Bunyi awal, bunyi akhir, dan nada. Ketuk tiap bagian.')}
          <section class="wr-card wr-syl"><button type="button" class="icon plain" id="play" aria-label="Dengarkan">${icon('sound')}</button>${han(zh(w, p), `big t${n}`)}<b class="whole t${n}">${p}</b><small>${esc(m)}</small>
          <div class="parts"><button type="button" data-s="${ka}"><b>${a}</b><small>bunyi awal</small></button><button type="button" data-s="${kb}"><b>${b}</b><small>bunyi akhir</small></button><button type="button" data-s="${key}">${contour(n, { grid: false })}<small>nada ${n}</small></button></div></section>
          <div class="wr-pick">${list.map((y, i) => `<button type="button" class="chip" data-k="${i}" aria-pressed="${i === k}">${han(zh(y[0], y[4]))}</button>`).join('')}</div>`);
        $('#play').addEventListener('click', () => sayKey(key));
        on('.parts button', (o) => sayKey(o.dataset.s));
        on('.wr-pick .chip', (o) => { if (Number(o.dataset.k) !== k) draw(Number(o.dataset.k)); });
        sayKey(key);
      };
      draw(0);
    },
    nada({ list }, x) {
      const how = ['datar dan tinggi', 'naik, seperti “Ya?”', 'rendah, lalu naik', 'turun dan tegas'];
      teach(x, `${head('Empat nada', 'Bunyinya sama, tetapi artinya berbeda. Ketuk dan tirukan.')}<div class="wr-tones">${list.map(([w, p, m, key], i) => `<button type="button" class="wr-card" data-k="${i}" data-s="${key}">${contour(i + 1)}<b class="t${i + 1}">${p}</b><span>${how[i]}</span><small>${han(zh(w, p))} ${esc(m)}</small></button>`).join('')}</div>`);
      on('.wr-tones button', (b) => { pressed('.wr-tones button', b); b.querySelector('svg').outerHTML = contour(Number(b.dataset.k) + 1, { run: true }); sayKey(b.dataset.s); });
    },
    /** Which of a few syllables is heard. */
    dengar({ k, o, a, after }, x) {
      const tone = new Set(o.map((p) => p.normalize('NFD').replace(/[\u0300\u0301\u0304\u030C]/g, ''))).size === 1 && o.length === 4;
      h.askOptions(x, {
        body: `<div class="prompt"><span class="label">${tone ? 'Nada berapa yang terdengar?' : 'Mana yang terdengar?'}</span>${play}</div>`, cls: 'two', a,
        opts: o.map((p, i) => `<b class="wr-py">${p}</b>${tone ? contour(Number(k[i].slice(-1)), { grid: false }) : ''}`),
        bind: () => { $('#play').addEventListener('click', () => sayKey(k[a])); sayKey(k[a]); }, after: () => { sayKey(k[a]); return [ans(after)]; },
      });
    },
    tabel({ title, note = 'Ketuk untuk mendengar.', cols, rows }, x) {
      const all = rows.flatMap((r) => r[1]);
      teach(x, `${head(title, note)}<div class="wr-table" style="--k:${cols}">${rows.map(([name, list]) => `<div>${name ? `<span>${esc(name)}</span>` : ''}${list.map(([b]) => `<button type="button" data-b="${b}">${b}</button>`).join('')}</div>`).join('')}</div><div class="wr-say" aria-live="polite"></div>`);
      const show = (el, sound) => {
        const [b, key, how] = all.find((y) => y[0] === el.dataset.b);
        pressed('.wr-table button', el); el.classList.add('seen');
        $('.wr-say').innerHTML = `<b>${b}</b><span>${esc(how)}</span>`;
        if (sound) sayKey(key);
      };
      on('.wr-table button', (b) => show(b, true));
      show($('.wr-table button'), false);
    },
    /** With or without a puff of breath, which moves a tissue in front of the mouth. */
    hembus({ list }, x) {
      const draw = (k) => {
        const [a, pa, sa, b, pb, sb] = list[k];
        teach(x, `${head('Dihembuskan atau tidak?', 'Coba dengan tisu di depan mulut.')}
          ${list.length > 1 ? `<div class="wr-pick left">${list.map((y, i) => `<button type="button" class="chip" data-k="${i}" aria-pressed="${i === k}">${y[0]} · ${y[3]}</button>`).join('')}</div>` : ''}
          <section class="wr-card wr-puff"><svg viewBox="0 0 320 170" aria-hidden="true">
            <path d="M52 168C58 146 56 134 50 122C38 96 40 52 66 32C92 12 128 20 138 48C141 58 141 66 142 72C146 82 156 88 155 94C154 98 148 98 146 100C147 104 151 106 150 110C149 113 146 113 144 114C146 118 148 120 146 125C143 134 128 134 116 134C112 144 112 156 116 168Z" fill="var(--surface-2)" stroke="var(--mute)" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M146 107L134 107" stroke="var(--accent)" stroke-width="3.5" stroke-linecap="round"/><circle cx="122" cy="72" r="4" fill="var(--ink)"/>
            <g class="air"><path d="M160 100H250"/><path d="M160 109H262"/><path d="M160 118H250"/></g>
            <g class="sheet0"><path d="M190 22H226L230 140Q219 146 208 140T186 140Z" fill="var(--bg)" stroke="var(--mute)" stroke-width="2.5" stroke-linejoin="round"/><path d="M199 40L198 124M213 40L214 124" stroke="var(--line)" stroke-width="2"/></g>
            <path d="M178 22H238" stroke="var(--mute)" stroke-width="5" stroke-linecap="round"/></svg>
            <div class="wr-two"><button type="button" data-s="${sa}"><b>${pa}</b><small>${a}: tanpa hembusan</small></button><button type="button" data-s="${sb}" data-puff="1"><b>${pb}</b><small>${b}: dihembuskan</small></button></div></section>`);
        on('.wr-pick .chip', (c) => { if (Number(c.dataset.k) !== k) draw(Number(c.dataset.k)); });
        on('.wr-two button', (c) => {
          const el = $('.wr-puff'); el.classList.remove('blow'); el.getBoundingClientRect();
          pressed('.wr-two button', c);
          if (c.dataset.puff) el.classList.add('blow');
          sayKey(c.dataset.s);
        });
      };
      draw(0);
    },
    /** The syllable that is heard, put together from a beginning, an end and a tone. */
    rakit({ a, aw, ak, p, k, after }, x) {
      const now = [null, null, null];
      stage().innerHTML = `<div class="q wr wr-build"><div class="prompt"><span class="label">Susun yang Anda dengar</span>${play}</div><div class="wr-out" aria-live="polite"></div>
        ${[['Bunyi awal', aw], ['Bunyi akhir', ak], ['Nada', [1, 2, 3, 4]]].map(([n, list], j) => `<div class="wr-row"><span>${n}</span><div>${list.map((v) => `<button type="button" data-j="${j}" data-v="${v}" aria-pressed="false"${j === 2 ? ` aria-label="Nada ${NAME[v]}"` : ''}>${j === 2 ? contour(v, { grid: false }) : v}</button>`).join('')}</div></div>`).join('')}</div>
        <div id="fb" class="still"><div class="row"><button type="button" class="btn primary grow" id="cont" disabled>Periksa</button></div></div>`;
      const spelt = (s, e) => (/^[jqx]$/.test(s) && e[0] === 'ü' ? `u${e.slice(1)}` : e);
      const slot = (v) => `<i${v ? ' class="full"' : ''}>${v || ''}</i>`;
      const show = () => {
        const [s, e, n] = now;
        $('.wr-out').innerHTML = s && e && n ? `<b class="t${n}">${marked(s, spelt(s, e), n)}</b>` : `${slot(s)}${slot(e)}${n ? contour(n, { grid: false }) : ''}`;
        $('#cont').disabled = now.includes(null);
      };
      const value = (b) => (b.dataset.j === '2' ? Number(b.dataset.v) : b.dataset.v);
      show();
      $('#play').addEventListener('click', () => sayKey(k)); sayKey(k);
      on('.wr-row button', (b) => { now[b.dataset.j] = value(b); $$(`.wr-row button[data-j="${b.dataset.j}"]`).forEach((o) => o.setAttribute('aria-pressed', o === b)); show(); });
      $('#cont').addEventListener('click', () => {
        const ok = now.every((v, j) => v === a[j]);
        $$('.wr-row button').forEach((b) => { const v = value(b); b.disabled = true; b.setAttribute('aria-pressed', 'false'); if (v === a[b.dataset.j]) b.classList.add('right'); else if (v === now[b.dataset.j]) b.classList.add('wrong'); });
        $('.wr-out').innerHTML = `<b class="t${a[2]}">${p}</b>`;
        x.mark(ok); h.studied(ok ? 1 : 0, 1); h.save();
        $('#fb').classList.remove('still');
        h.verdict(ok, ans(after), x.next);
        sayKey(k);
      });
    },
    /** What is spelt otherwise when no consonant comes before it. */
    ejaan({ title, note, list }, x) {
      teach(x, `${head(title, note)}<div class="wr-spell">${list.map(([from, to, key]) => `<button type="button" class="wr-card" data-s="${key}"><span>${from}</span>${icon('right')}<b>${to}</b></button>`).join('')}</div>`);
      on('.wr-spell button', (b) => { pressed('.wr-spell button', b); sayKey(b.dataset.s); });
    },
    /** Words that are said with other tones than they are written with. */
    ubah({ title, note, list }, x) {
      teach(x, `${head(title, note)}<div class="wr-list">${list.map(([w, p, tones, m], i) => `<button type="button" class="wr-card" data-k="${i}"><span class="wd">${han(zh(w, p))}<b>${esc(p)}</b><small>${esc(m)}</small></span>${melody(tones)}</button>`).join('')}</div>`);
      on('.wr-list button', (b) => { const [w, , tones, , said] = list[b.dataset.k]; pressed('.wr-list button', b); b.querySelector('.wr-mel').outerHTML = melody(tones, { run: true }); say(w, said); });
    },
    tanya(q, x) {
      const { o, a } = mixed(q);
      h.askOptions(x, { body: `<div class="prompt"><p class="wr-ask">${mix(q.q)}</p></div>`, cls: 'two', a, opts: o.map((t) => (/\p{Script=Han}/u.test(t) ? `<span class="hz wr-han" lang="zh-CN">${esc(zh(t))}</span>` : `<b class="wr-mid">${esc(t)}</b>`)), after: () => { say(...q.say); return [ans(q.after)]; } });
    },
    /** A word is heard: which hanzi are these? */
    kata(q, x) {
      const { o, a } = mixed(q);
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Kata mana yang terdengar?</span>${play}</div>`, cls: 'two', a, opts: o.map((t) => `<span class="hz wr-han" lang="zh-CN">${esc(zh(t))}</span>`), bind: () => { $('#play').addEventListener('click', () => say(...q.say)); say(...q.say); }, after: () => { say(...q.say); return [ans(q.after)]; } });
    },
    lafal(q, x) {
      const { o, a } = mixed(q);
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Bagaimana ini dibaca?</span><span class="hz word" lang="zh-CN">${esc(zh(...q.say))}</span></div>`, cls: 'two', a, opts: o.map((t) => `<b class="wr-mid">${esc(t)}</b>`), after: () => { say(...q.say); return [ans(q.after)]; } });
    },
    aturan({ title, list }, x) {
      teach(x, `${head(title)}<div class="wr-list">${list.map(([rule, ex]) => `<div class="wr-card wr-rule"><p>${esc(rule)}</p><div>${ex.map((p) => `<b>${esc(p)}</b>`).join('')}</div></div>`).join('')}</div>`);
    },
    /** Tap the letter that carries the tone mark, one syllable after the other. */
    tanda({ list }, x) {
      let k = 0; let slips = 0;
      const draw = () => {
        const [plain, at, p, w, key] = list[k]; const n = Number(key.slice(-1)); let missed = false;
        stage().innerHTML = `<div class="q wr"><div class="prompt"><span class="label">Ketuk huruf yang mendapat tanda nada</span><span class="hz word" lang="zh-CN">${esc(zh(w, p))}</span>${contour(n, { grid: false })}</div>
          <div class="wr-letters t${n}">${[...plain].map((c, i) => `<button type="button" data-i="${i}">${c}</button>`).join('')}</div><div class="wr-dots" aria-hidden="true">${list.map((_, i) => `<i${i < k ? ' class="ok"' : ''}></i>`).join('')}</div></div><div id="fb" aria-live="polite"></div>`;
        x.head(k / list.length);
        on('.wr-letters button', (b) => {
          if (Number(b.dataset.i) !== at) { if (!missed) { missed = true; slips++; } b.classList.add('wrong'); b.disabled = true; shake(b); return; }
          b.textContent = p.normalize('NFC').charAt(at); b.classList.add('right');
          $$('.wr-letters button').forEach((o) => { o.disabled = true; });
          sayKey(key); k++;
          if (k < list.length) { const el = b; setTimeout(() => { if (el.isConnected) draw(); }, 850); return; }
          $$('.wr-dots i').forEach((i) => i.classList.add('ok'));
          const ok = slips < 2; x.mark(ok); h.studied(ok ? 1 : 0, 1); h.save();
          h.verdict(ok, ans(slips ? `${slips} dari ${list.length} meleset pada ketukan pertama.` : 'Semua langsung tepat.'), x.next, { right: 'Bagus!' });
        });
      };
      draw();
    },
    /** Which tones a word has, by ear. */
    pola({ say: w, o, a, after }, x) {
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Nada apa yang terdengar?</span>${play}</div>`, cls: 'two', a, opts: o.map((t) => melody(t)), bind: () => { $('#play').addEventListener('click', () => say(...w)); say(...w); }, after: () => { say(...w); return [`<span class="ans">${han(zh(...w))} ${mix(after)}</span>`]; } });
    },
    /** The melody of whole sentences: its end rises or falls. */
    lagu({ title, note, list }, x) {
      const way = (up) => `<svg class="wr-way${up ? ' up' : ''}" viewBox="0 0 60 40" aria-hidden="true"><path d="${up ? 'M6 26C22 26 34 24 50 8M38 8H50V20' : 'M6 12C22 12 34 14 50 32M50 20V32H38'}"/></svg>`;
      teach(x, `${head(title, note)}<div class="wr-list">${list.map((s, i) => `<button type="button" class="wr-card" data-k="${i}"><span class="wd"><span class="rtext hz" lang="zh-CN">${still(s.words)}</span><small>${esc(s.tr)}</small></span><span role="img" aria-label="${s.up ? 'naik' : 'turun'} di akhir">${way(s.up)}</span></button>`).join('')}</div>`);
      on('.wr-list button', (b) => { const s = list[b.dataset.k]; pressed('.wr-list button', b); h.saySentence(s.zh, s.words); });
    },
    arah({ s, a, after }, x) {
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Akhir kalimatnya naik atau turun?</span>${play}<p class="rtext hz" lang="zh-CN">${still(s.words)}</p></div>`, cls: 'two', a, opts: ['<b class="wr-mid">Naik</b>', '<b class="wr-mid">Turun</b>'], bind: () => { $('#play').addEventListener('click', () => h.saySentence(s.zh, s.words)); h.saySentence(s.zh, s.words); }, after: () => [ans(after)] });
    },

    /* ---------- hanzi ---------- */

    /** Pictures that became hanzi. */
    asal({ title, note, list }, x) {
      teach(x, `${head(title, note)}<div class="wr-from">${list.map(([c, p, m, pic], i) => `<button type="button" class="wr-card" data-k="${i}"><span class="pair">${picture(pic)}${icon('right')}<span class="gm">${glyph(x.glyphs[c])}</span></span><b>${esc(p)}</b><small>${esc(m)}</small></button>`).join('')}</div>`);
      on('.wr-from button', (b) => { const [c, p] = list[b.dataset.k]; pressed('.wr-from button', b); writeOut(b.querySelector('.gm'), x.glyphs[c], 420); say(c, p); });
    },
    kira(q, x) {
      const { o, a } = mixed(q);
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Hanzi mana yang berasal dari gambar ini?</span><span class="wr-pic">${picture(q.pic)}</span></div>`, cls: 'two', a, opts: o.map((c) => glyph(x.glyphs[c])), after: () => { const [p] = q.after.split(':'); say(o[a], p); return [`<span class="ans">${han(o[a])} ${mix(q.after, true)}</span>`]; } });
    },
    /** A part for the meaning and a part for the sound. */
    rumus({ w: [c, p, m], r, sem, pho, note = '', two }, x) {
      const d = x.glyphs[c]; const rest = d.strokes.map((_, i) => i).filter((i) => !r.includes(i));
      teach(x, `${head(two ? 'Dua arti menjadi satu' : 'Arti dan bunyi dalam satu hanzi', note)}<button type="button" class="wr-card wr-sum" id="play" aria-label="Dengarkan ${esc(p)}"><span class="gm">${glyph(d, (i) => (r.includes(i) ? 'red' : 'blue'))}</span><b>${esc(p)}</b><small>${esc(m)}</small></button>
        <div class="wr-parts"><div class="wr-card">${glyph(d, () => 'red', { only: r })}<span><b>Arti</b>${mix(sem.join(' '), true)}</span></div><div class="wr-card">${glyph(d, () => 'blue', { only: rest })}<span><b>${two ? 'Arti' : 'Bunyi'}</b>${mix(pho.join(' '), true)}</span></div></div>`);
      $('#play').addEventListener('click', () => say(c, p)); say(c, p);
    },
    goresan({ title, list }, x) {
      teach(x, `${head(title, 'Ketuk untuk melihat arahnya.')}<div class="wr-strokes">${list.map(([, p, how, c, i], k) => `<button type="button" class="wr-card" data-k="${k}"><span class="gm">${glyph(x.glyphs[c], (j) => (j === i ? 'red' : 'dim'))}</span><b>${esc(p)}</b><small>${esc(how)}</small></button>`).join('')}</div>`);
      on('.wr-strokes button', (b) => { const [name, p, , c, i] = list[b.dataset.k]; pressed('.wr-strokes button', b); b.querySelector('.gm').innerHTML = glyph(x.glyphs[c], () => 'dim', { write: i }); say(name, p); });
    },
    nama(q, x) {
      const { o, a } = mixed(q); const [c, i] = q.w;
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Apa nama goresan yang merah?</span>${box(glyph(x.glyphs[c], (j) => (j === i ? 'red' : 'ink')))}</div>`, cls: 'two', a, opts: o.map(([, p]) => `<b class="wr-mid">${esc(p)}</b>`), after: () => { say(...o[a]); return [ans(`${o[a][1]}: ${q.after}`, true)]; } });
    },
    urutan({ title, list }, x) {
      teach(x, `${head(title, 'Ketuk Putar untuk melihatnya ditulis.')}${list.map(([rule, c], k) => `<section class="wr-card wr-order"><div><b>${esc(rule)}</b><button type="button" class="btn sm" data-k="${k}">${icon('play')} Putar</button></div>
        <div class="steps0">${x.glyphs[c].strokes.map((_, n) => `<span>${glyph(x.glyphs[c], (i) => (i < n ? 'ink' : i === n ? 'red' : 'dim'))}</span>`).join('')}<span class="gm">${glyph(x.glyphs[c])}</span></div></section>`).join('')}`);
      const run = (k) => writeOut($$('.wr-order .gm')[k], x.glyphs[list[k][1]]);
      on('.wr-order .btn', (b) => run(Number(b.dataset.k)));
      run(0);
    },
    /** Tap the strokes in the order they are written. */
    ketuk({ w: [c, p], ex, after }, x) {
      const d = x.glyphs[c]; const n = d.strokes.length; let k = 0; let slips = 0;
      stage().innerHTML = `<div class="q wr"><div class="prompt"><span class="label">Ketuk goresannya menurut urutan menulis</span><span>${han(c)} ${esc(p)}${ex ? `, seperti dalam ${han(ex[0])} (${esc(ex[1])})` : ''}</span></div>${box('', 'wr-box')}<div class="wr-dots" aria-hidden="true">${'<i></i>'.repeat(n)}</div></div><div id="fb" aria-live="polite"></div>`;
      const draw = (fresh) => {
        $('#wr-box').innerHTML = glyph(d, (i) => (i < k - (fresh ? 1 : 0) ? 'ink' : 'dim'), { write: fresh ? k - 1 : -1, tap: k < n, dark: true });
        $$('.wr-dots i').forEach((el, i) => el.classList.toggle('ok', i < k));
        $$('.tap').forEach((g) => {
          const hit = () => {
            const i = Number(g.dataset.i);
            if (i > k) { slips++; shake($('#wr-box')); return; }
            if (i < k) return;
            k++; draw(true);
            if (k < n) return;
            say(c, p); const ok = !slips; x.mark(ok); h.studied(ok ? 1 : 0, 1); h.save(); h.verdict(ok, ans(after, true), x.next);
          };
          g.addEventListener('click', hit);
          g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hit(); } });
        });
      };
      draw(false);
    },
    /** Write it with a finger; after two misses the stroke is shown. */
    tulis({ w: [c, p, m] }, x) {
      stage().innerHTML = `<div class="q wr"><div class="prompt"><span class="label">Tulis dengan jari</span><b class="wr-py">${esc(p)}</b><span class="mean">${esc(m)}</span></div>${box('', 'wr-box')}</div><div id="fb" class="still"><div class="row"><button type="button" class="btn grow" id="cont">Lihat caranya</button></div></div>`;
      const el = $('#wr-box'); el.style.touchAction = 'none';
      h.loadWriter().then((Writer) => {
        if (!el.isConnected) return;
        const side = el.clientWidth; const css = getComputedStyle(document.documentElement); const colour = (v) => css.getPropertyValue(v).trim();
        const w = Writer.create(el, c, { width: side, height: side, padding: 14, showCharacter: false, showOutline: true, outlineColor: colour('--line'), strokeColor: colour('--ink'), highlightColor: colour('--accent'), drawingColor: colour('--accent'), drawingWidth: 14, charDataLoader: () => x.glyphs[c] });
        let shown = 0;
        const start = () => w.quiz({ showHintAfterMisses: 2, onComplete: ({ totalMistakes }) => {
          say(c, p); const ok = totalMistakes < 3; x.mark(ok); h.studied(ok ? 1 : 0, 1); h.save();
          $('#fb').classList.remove('still');
          h.verdict(ok, `<span class="ans">${han(c)} ${esc(p)}: ${esc(m)}. ${totalMistakes ? `${totalMistakes} goresan meleset.` : 'Semua goresan tepat.'}</span>`, x.next);
        } });
        $('#cont').addEventListener('click', () => {
          if (!$('#fb.still')) return;
          w.cancelQuiz(); const mine = ++shown;
          w.animateCharacter({ onComplete: () => setTimeout(() => { if (el.isConnected && mine === shown) { w.hideCharacter(); start(); } }, 500) });
        });
        start();
      }).catch(() => { if (el.isConnected) { x.next(); h.toast('Papan tulis tidak dapat dimuat.'); } });
    },
    /** How the parts of a hanzi stand. */
    struktur({ title, note, list }, x) {
      const hue = (groups) => (i) => { const g = groups.findIndex((r) => r.includes(i)); return g === 0 ? 'red' : g === 1 ? 'gold' : 'blue'; };
      teach(x, `${head(title, note)}<div class="wr-strokes">${list.map(([name, [c, p, m], groups], k) => `<button type="button" class="wr-card" data-k="${k}"><span class="gm">${glyph(x.glyphs[c], hue(groups))}</span><b>${esc(name)}</b><small>${esc(p)}: ${esc(m)}</small></button>`).join('')}</div>`);
      on('.wr-strokes button', (b) => { const [, [c, p]] = list[b.dataset.k]; pressed('.wr-strokes button', b); say(c, p); });
    },
    susunan(q, x) {
      const { o, a } = mixed(q); const [c, p, m] = q.w; const hue = (i) => { const g = q.r.findIndex((r) => r.includes(i)); return g === 0 ? 'red' : g === 1 ? 'gold' : 'blue'; };
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Bagaimana susunannya?</span>${box(glyph(x.glyphs[c]), 'wr-box')}<span>${esc(p)}: ${esc(m)}</span></div>`, cls: 'two', a, opts: o.map((t) => `<b class="wr-mid">${esc(t)}</b>`), after: () => { say(c, p); $('#wr-box').innerHTML = glyph(x.glyphs[c], q.r.length ? hue : undefined); return [ans(q.after, true)]; } });
    },
    radikal({ title, list, pho }, x) {
      teach(x, `${head(title, `Bagian ini memberi petunjuk ${pho ? 'bunyi' : 'arti'}. Ketuk hanzinya untuk mendengar.`)}${list.map(([c, only, name, note, ex]) => `<section class="wr-card wr-rad"><div class="kp">${glyph(x.glyphs[c], () => (pho ? 'blue' : 'red'), { only })}<div><b>${mix(name, true)}</b><small>${mix(note, true)}</small></div></div>
        <div class="ex${ex.length === 4 ? ' four' : ''}">${ex.map(([e, r, p, m]) => `<button type="button" data-c="${e}" data-p="${esc(p)}">${glyph(x.glyphs[e], pho ? (i) => (r.includes(i) ? 'red' : 'blue') : inRed(r))}<b>${esc(p)}</b><small>${esc(m)}</small></button>`).join('')}</div></section>`).join('')}`);
      on('.wr-rad .ex button', (b) => { pressed('.wr-rad .ex button', b); say(b.dataset.c, b.dataset.p); });
    },
    /** What a hanzi not learned yet may mean, by its radical. */
    tebak(q, x) {
      const { o, a } = mixed(q); const [c, p, m] = q.w;
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Hanzi ini belum Anda pelajari. Kira-kira apa artinya?</span>${box(glyph(x.glyphs[c], inRed(q.r)))}</div>`, cls: 'two', a, opts: o.map((t) => `<b class="wr-mean">${esc(t)}</b>`), after: () => { say(c, p); return [`<span class="ans">${han(c)} ${esc(p)}: ${esc(m)}. ${mix(q.after, true)}</span>`]; } });
    },
    pasang(q, x) {
      const { o, a } = mixed(q); const [c, p, m] = q.w;
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Bagian mana yang hilang?</span>${box(glyph(x.glyphs[c], (i) => (q.r.includes(i) ? '' : 'ink')), 'wr-box')}<span><b class="wr-mid">${esc(p)}</b> ${esc(m)}</span></div>`, cls: 'two wr-four', a, opts: o.map(([e, only]) => glyph(x.glyphs[e], () => 'ink', { only })), after: () => { say(c, p); $('#wr-box').innerHTML = glyph(x.glyphs[c], inRed(q.r)); return [`<span class="ans">${han(c)} ${esc(p)}: ${esc(m)}. ${mix(q.after, true)}</span>`]; } });
    },
    /** A new word made of two that are known. */
    bentuk(q, x) {
      const { o, a } = mixed(q);
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Kata baru dari kata yang sudah dikenal</span><div class="wr-eq"><span>${han(q.x[0])}<small>${esc(q.x[1])}</small></span><i>+</i><span>${han(q.y[0])}<small>${esc(q.y[1])}</small></span><i>=</i><span>${han(q.w[0])}<small>?</small></span></div><span class="mean">Jadi, apa artinya?</span></div>`, cls: 'one', a, opts: o.map((t) => esc(t)), after: () => { say(...q.w); return [`<span class="ans">${han(q.w[0])} ${esc(q.w[1])}: ${esc(o[a])}. ${mix(q.after, true)}</span>`]; } });
    },
    mirip({ note, list }, x) {
      teach(x, `${head('Mirip, tetapi berbeda', 'Ketuk untuk mendengar.')}<div class="wr-strokes like">${list.map(([c, r, p, m, why], k) => `<button type="button" class="wr-card" data-k="${k}"><span class="gm">${glyph(x.glyphs[c], inRed(r))}</span><b>${esc(p)}</b><span>${esc(m)}</span><small>${mix(why, true)}</small></button>`).join('')}</div><p class="wr-note">${mix(note, true)}</p>`);
      on('.wr-strokes button', (b) => { const [c, , p] = list[b.dataset.k]; pressed('.wr-strokes button', b); say(c, p); });
    },
    lengkapi(q, x) {
      const { o, a } = mixed(q); const { s, at } = q;
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Pilih hanzinya</span><p class="wr-sent hz" lang="zh-CN">${esc(s.zh.slice(0, at))}<i class="gap"></i>${esc(s.zh.slice(at + 1))}</p><span class="muted">${esc(s.tr)}</span></div>`, cls: 'two', a, opts: o.map((c) => han(c, 'wr-han')), after: () => { h.saySentence(s.zh, s.words); return [ans(q.after, true), h.sentHtml(s.words)]; } });
    },
    bacaan({ c, list }, x) {
      teach(x, `${head(`Satu hanzi, ${['', '', 'dua', 'tiga', 'empat'][list.length]} bacaan`, 'Bacaannya bergantung pada katanya. Ketuk untuk mendengar.')}${box(glyph(x.glyphs[c]))}<div class="wr-reads">${list.map(([p, words]) => `<div class="wr-card"><b class="t${h.toneOf(p)}">${esc(p)}</b><div>${words.map(([w, wp, m]) => `<button type="button" data-w="${esc(w)}" data-p="${esc(wp)}">${han(w)}<small>${esc(wp)}<br>${esc(m)}</small>${icon('sound')}</button>`).join('')}</div></div>`).join('')}</div>`);
      on('.wr-reads button', (b) => say(b.dataset.w, b.dataset.p));
    },
    dibaca(q, x) {
      const { o, a } = mixed(q); const { s, at } = q;
      h.askOptions(x, { body: `<div class="prompt"><span class="label">Bagaimana hanzi bergaris itu dibaca?</span><p class="wr-sent hz" lang="zh-CN">${esc(s.zh.slice(0, at))}<u>${esc(s.zh[at])}</u>${esc(s.zh.slice(at + 1))}</p><span class="muted">${esc(s.tr)}</span></div>`, cls: o.length === 3 ? 'three' : 'two', a, opts: o.map((p) => `<b class="wr-py">${esc(p)}</b>`), after: () => { say(...q.say); return [ans(q.after, true), h.sentHtml(s.words)]; } });
    },
  };
}
