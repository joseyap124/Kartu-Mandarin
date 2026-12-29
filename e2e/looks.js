// For the browser tests: what a screen looks like, measured in the page.

/** Text whose contrast with what is behind it is under WCAG AA (4.5:1, large text 3:1). */
export const faint = () => {
  const rgba = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] === undefined ? 1 : m[3] }; };
  const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = (c) => { const [r, g, b] = [c.r, c.g, c.b].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = [];
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg, dialog:not([open]), [aria-hidden=true], :disabled, [aria-disabled=true]')) continue;
    const field = e.matches('input:not([type=checkbox]):not([type=radio]), textarea, select');
    if (!field && ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(e); const box = e.getBoundingClientRect();
    if (s.visibility === 'hidden' || box.width < 2 || box.height < 2) continue;
    let shows = 1; let picture = false; const layers = [];
    for (let p = e; p; p = p.parentElement) {
      const t = getComputedStyle(p); shows *= Number(t.opacity);
      if (t.backgroundImage !== 'none') picture = true;
      const c = rgba(t.backgroundColor); if (c.a > 0) { layers.push(c); if (c.a === 1) break; }
    }
    if (picture || shows < 0.05) continue;
    let back = layers.length && layers[layers.length - 1].a === 1 ? layers.pop() : { r: 255, g: 255, b: 255, a: 1 };
    while (layers.length) back = over(layers.pop(), back);
    const ink = rgba(s.color); ink.a *= shows;
    const [hi, lo] = [lum(over(ink, back)), lum(back)].sort((m, n) => n - m);
    const ratio = (hi + 0.05) / (lo + 0.05); const size = parseFloat(s.fontSize);
    const need = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
    if (ratio < need - 0.05) bad.push(`${ratio.toFixed(1)}:1 <${e.tagName.toLowerCase()} class="${e.className}"> ${(e.innerText || e.value || '').trim().slice(0, 30)}`);
  }
  return [...new Set(bad)];
};
/** Buttons, links and fields that reach past the screen (outside a strip that scrolls sideways) or whose text does not fit. */
export const outside = () => {
  const bad = document.documentElement.scrollWidth > innerWidth + 1 ? [`the page scrolls sideways: ${document.documentElement.scrollWidth} px`] : [];
  const strip = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true; return false; };
  for (const e of document.querySelectorAll('button, a, input, textarea, #app .q, .card, h1, h2')) {
    const box = e.getBoundingClientRect();
    if (box.width < 2 || box.height < 2 || e.closest('dialog:not([open])') || getComputedStyle(e).visibility === 'hidden') continue;
    const name = `<${e.tagName.toLowerCase()} class="${e.className}"> ${(e.innerText || '').trim().slice(0, 30)}`;
    if ((box.right > innerWidth + 1 || box.left < -1) && !strip(e)) bad.push(`past the edge (${Math.round(box.left)}–${Math.round(box.right)}): ${name}`);
    else if (e.matches('button') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow === 'visible') bad.push(`text wider than its button: ${name}`);
  }
  return bad;
};

