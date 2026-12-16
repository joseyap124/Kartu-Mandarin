// Generates web/img/lab/*.svg: line drawings for the concrete words of the Laboratorium sets.
// Own drawings on a 48 grid (stroke 2.5); some Tabler icons (MIT, see web/img/lab/LICENSE-tabler.txt)
// on their 24 grid (stroke 1.25), so all lines look equally thick. Same style as scripts/mesin-img.mjs.
// Run: npm i --no-save @iconify-json/tabler && node scripts/lab-img.mjs web/img/lab && node scripts/lab-sets.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const tabler = require('@iconify-json/tabler/icons.json');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });

const f = (n) => +n.toFixed(2);
const circ = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const around = (cx, cy, r, n, fn, off = 0) => Array.from({ length: n }, (_, i) => { const a = off + (i / n) * 2 * Math.PI; return fn(f(cx + r * Math.cos(a)), f(cy + r * Math.sin(a)), a); }).join('');
const rot = (deg, inner) => `<g transform="rotate(${deg} 24 24)">${inner}</g>`;
const drop = (x, y) => `<path d="M${x} ${y}q-3 4.5 0 6.5q3 -2 0 -6.5Z"/>`;
const wave = (x, y, n, w = 7) => `<path d="M${x} ${y}${Array.from({ length: n }, () => `q${w / 2} -2 ${w} 0`).join('')}"/>`;
// An open test tube from (x, top) down to y = bottom, d wide.
const tube = (x, top, bottom, d = 8) => `<path d="M${x} ${top}v${bottom - top - d / 2}a${d / 2} ${d / 2} 0 0 0 ${d} 0v${-(bottom - top - d / 2)}"/>`;

const own = {
  // ---- lab-01: alat gelas & dasar
  烧杯: '<path d="M8 5l4 3v32a3 3 0 0 0 3 3h18a3 3 0 0 0 3 -3v-35"/><path d="M30 14h6M32 20h4M30 26h6"/>' + wave(12, 32, 3, 8),
  试管: rot(20, '<path d="M17 4h14"/>' + tube(20, 4, 44) + '<path d="M20 30h8"/>'),
  试管架: '<path d="M4 20h40v6h-40z"/><path d="M7 26v17M41 26v17M4 43h40"/>' +
    [10, 21, 32].map((x) => `<path d="M${x} 6v14M${x + 6} 6v14M${x} 26v8a3 3 0 0 0 6 0v-8"/>`).join(''),
  试管夹: tube(30, 4, 44) + '<path d="M28 4h12"/><rect x="3" y="14" width="22" height="7" rx="2"/><path d="M25 13h17v9h-17"/>',
  量筒: '<path d="M11 44h26"/><path d="M18 44v-38h12v38"/><path d="M16 6h4M30 6h2"/><path d="M18 12h5M18 18h3M18 24h5M18 30h3M18 36h5"/>',
  锥形瓶: '<path d="M18 4h12"/><path d="M20 4v14l-12 22a3 3 0 0 0 2.6 4.5h26.8a3 3 0 0 0 2.6 -4.5l-12 -22v-14"/><path d="M11.3 34h25.4"/>',
  烧瓶: '<path d="M17 4h14"/><path d="M20 4v13.6M28 4v13.6"/><path d="M20 17.6a13.6 13.6 0 1 0 8 0"/><path d="M10.7 33h26.6"/>',
  容量瓶: '<rect x="20.5" y="2" width="7" height="5" rx="1"/><path d="M22 7v19M26 7v19"/><path d="M19.5 14h9"/><path d="M22 26l-11 9a6 6 0 0 0 3.5 9.5h19a6 6 0 0 0 3.5 -9.5l-11 -9"/>',
  滴管: '<rect x="19" y="3" width="10" height="13" rx="5"/><path d="M17 16h14"/><path d="M21 16v18l3 5l3 -5v-18"/>' + drop(24, 41),
  移液管: '<path d="M22.5 2v13.5M25.5 2v13.5"/><path d="M20.5 8h7"/><ellipse cx="24" cy="23" rx="5.5" ry="8"/><path d="M22.5 30.5v11l1.5 4l1.5 -4v-11"/>',
  漏斗: '<path d="M6 8h36l-15 17v19h-6v-19z"/><path d="M11 13h26"/>',
  玻璃棒: '<path d="M10 18v22a3 3 0 0 0 3 3h20a3 3 0 0 0 3 -3v-22"/><path d="M17 38L38 4"/><path d="M10 30q6 3 12 0t14 0"/>',
  培养皿: '<ellipse cx="24" cy="22" rx="19" ry="8"/><path d="M5 22v5a19 8 0 0 0 38 0v-5"/>' + circ(17, 21, 1.6) + circ(27, 19, 2.2) + circ(29, 25, 1.4) + circ(20, 25.5, 1),
  酒精灯: '<path d="M9 43q-1 -14 15 -16q16 2 15 16z"/><path d="M20 27v-5h8v5"/><path d="M24 22v-3"/><path d="M24 19q-5 -5 0 -14q5 9 0 14z"/>',
  铁架台: '<path d="M6 42h32v4h-32z"/><path d="M12 42v-39"/><path d="M10 11h4v5h-4zM10 26h4v5h-4z"/><path d="M14 13.5h14"/><ellipse cx="35" cy="13.5" rx="7" ry="2.5"/><path d="M14 28.5h12M26 25v7"/>',
  研钵: '<path d="M5 22h38a19 16 0 0 1 -38 0z"/><path d="M18 37l-2 6h16l-2 -6"/><path d="M27 24L40 4"/><path d="M25.5 26.5a3 3 0 0 0 5 -3"/>',
  蒸发皿: '<path d="M3 22h42"/><path d="M5 22a19 12 0 0 0 38 0"/><path d="M3 22l-1 -2"/><path d="M18 16q-3 -4 0 -8t0 -6M26 16q-3 -4 0 -8t0 -6M34 16q-3 -4 0 -8t0 -6"/>',
  坩埚: '<path d="M12 18h24l-2.5 21a5 5 0 0 1 -5 4.5h-9a5 5 0 0 1 -5 -4.5z"/><path d="M10 15q14 -7 28 0z"/>' + circ(24, 9, 1.8) + '<path d="M5 29h10M33 29h10"/>',
  洗瓶: '<path d="M14 44h18a3 3 0 0 0 3 -3v-18q0 -4 -4 -5h-16q-4 1 -4 5v18a3 3 0 0 0 3 3z"/><path d="M19 18v-5h8v5"/><path d="M23 13v-7h15l5 5"/>',
  // ---- lab-02: alat ukur & instrumen
  电子天平: '<rect x="4" y="30" width="40" height="13" rx="2"/><path d="M8 34h13v5h-13z"/>' + circ(31, 36.5, 1.8) + circ(37.5, 36.5, 1.8) + '<path d="M24 30v-4M9 26h30"/><path d="M15 26v-6h18v6"/>',
  离心机: circ(24, 24, 20) + circ(24, 24, 5) + around(24, 24, 12.5, 6, (x, y) => circ(x, y, 3)) + '<path d="M38 7a20 20 0 0 1 5 9"/><path d="M43 16l0.5 -4.5M43 16l-4 -2"/>',
  烘箱: '<rect x="5" y="6" width="38" height="35" rx="2"/><rect x="10" y="11" width="21" height="25" rx="1"/><path d="M15 18q2 3 0 6t0 6M20.5 18q2 3 0 6t0 6M26 18q2 3 0 6t0 6"/>' + circ(37.5, 15, 2) + circ(37.5, 23, 2) + '<path d="M9 41v3M39 41v3"/>',
  通风橱: '<path d="M6 44v-40h36v40"/><path d="M6 34h36"/><path d="M10 10h28v17h-28z"/><path d="M10 20h28"/><path d="M18 4l6 -3l6 3"/><path d="M12 34v10M36 34v10"/>',
  水浴锅: '<path d="M6 22h36v19a3 3 0 0 1 -3 3h-30a3 3 0 0 1 -3 -3z"/>' + wave(6, 29, 6, 6) + tube(14, 6, 36, 6) + tube(27, 6, 36, 6) + circ(37, 38, 1.8),
  搅拌器: '<path d="M5 34h38v8a2 2 0 0 1 -2 2h-34a2 2 0 0 1 -2 -2z"/>' + circ(36, 39, 2) + '<path d="M10 39h12"/><path d="M12 6v24a2 2 0 0 0 2 2h20a2 2 0 0 0 2 -2v-24"/><rect x="18" y="26" width="12" height="3" rx="1.5"/><path d="M12 14q6 4 12 0t12 0"/>',
  酸度计: '<rect x="3" y="6" width="22" height="32" rx="3"/><path d="M7 10h14v9h-14z"/>' + circ(10, 27, 2) + circ(18, 27, 2) + '<path d="M10 33h8"/><path d="M25 22q10 0 11 4"/><rect x="33" y="26" width="6" height="18" rx="3"/>',
  // ---- lab-03: keselamatan
  实验服: '<path d="M16 5l-10 5l-3 22h6l1 -12v24h28v-24l1 12h6l-3 -22l-10 -5"/><path d="M16 5l8 14l8 -14"/><path d="M24 19v25"/><path d="M13 31h7M28 31h7"/>' + circ(27, 25, 0.6) + circ(27, 36, 0.6),
  护目镜: '<path d="M3 23h4M41 23h4"/><path d="M9 15h30a2 2 0 0 1 2 2v11a6 6 0 0 1 -6 6h-6l-3 -5h-4l-3 5h-6a6 6 0 0 1 -6 -6v-11a2 2 0 0 1 2 -2z"/><path d="M12 19h7M29 19h7"/>',
  手套: '<path d="M15 45v-8l-7 -11q-2 -4 2 -5q2 0 4 3l3 4v-20a2.5 2.5 0 0 1 5 0v14v-17a2.5 2.5 0 0 1 5 0v17v-15a2.5 2.5 0 0 1 5 0v15v-11a2.5 2.5 0 0 1 5 0v17q0 8 -6 12v5"/><path d="M15 40h18"/>',
  洗眼器: '<path d="M8 30h32a16 10 0 0 1 -32 0z"/><path d="M24 40v6M18 46h12"/><path d="M17 30v-6M31 30v-6"/><path d="M15 24h4M29 24h4"/><path d="M17 20q0 -8 -6 -12M31 20q0 -8 6 -12M17 20q-1 -5 3 -9M31 20q1 -5 -3 -9"/>',
  // ---- lab-04/05/06: zat, proses, bahan
  沉淀: '<path d="M17 4h14"/>' + tube(20, 4, 44) + '<path d="M20 18h8"/>' + circ(22.5, 39, 1) + circ(25.5, 40, 1) + circ(24, 37.5, 1) + circ(23, 42, 0.8) + circ(26, 37, 0.8),
  过滤: '<path d="M8 4h32l-13 14v9h-6v-9z"/><path d="M12 6l12 12l12 -12"/><path d="M10 24v17a3 3 0 0 0 3 3h22a3 3 0 0 0 3 -3v-17"/>' + drop(24, 29) + '<path d="M10 38h28"/>',
  滤纸: circ(24, 24, 20) + '<path d="M4 24h40M24 4v40"/><path d="M10 10l28 28M38 10l-28 28" stroke-dasharray="2 4"/>',
  石蕊: '<rect x="17" y="3" width="14" height="42" rx="1"/><path d="M17 29h14"/><path d="M17 33l4 -4M17 38l9 -9M17 43l14 -14M22 45l9 -9M27 45l4 -4"/>',
  // ---- lab-04/07/08/10/11/12: added for concrete words
  晶体: '<path d="M24 3l10 8v22l-10 12l-10 -12v-22z"/><path d="M14 11l10 6l10 -6M24 17v28"/>',
  细胞: circ(24, 24, 19) + circ(21, 22, 6) + circ(20, 21, 1.5) + '<path d="M29 33q3 -2 6 0"/>' + circ(33, 15, 1.5) + circ(13, 33, 1.5),
  细菌: rot(-25, '<rect x="8" y="17" width="28" height="14" rx="7"/><path d="M36 24q2 -3 4 0t4 0"/>' + circ(16, 24, 1) + circ(22, 22, 1) + circ(28, 26, 1)),
  培养基: '<path d="M3 23h42v6h-42z"/><path d="M5 29h38v8a2 2 0 0 1 -2 2h-34a2 2 0 0 1 -2 -2z"/><path d="M5 34h38"/>',
  菌落: circ(24, 24, 20) + circ(24, 24, 16.5) + circ(17, 18, 3) + circ(29, 16, 2) + circ(31, 28, 3.5) + circ(19, 31, 2) + circ(25, 24, 1.5),
  载玻片: '<rect x="3" y="17" width="42" height="14" rx="1"/><path d="M11 17v14"/><path d="M5 20l4 4M5 25l4 4"/>' + circ(28, 24, 3),
  盖玻片: '<rect x="3" y="14" width="42" height="20" rx="1"/><rect x="18" y="16" width="16" height="16"/><path d="M18 22l6 -6M18 28l12 -12M22 32l12 -12M28 32l6 -6"/>',
  移液器: '<path d="M22 3h8M26 3v5"/><rect x="20" y="8" width="12" height="20" rx="4"/><path d="M32 13h4v7h-4"/><path d="M23 28l1 8h4l1 -8"/><path d="M24 36l2 9l2 -9"/>',
  离心管: '<path d="M17 4h14v6h-14z"/><path d="M18 10v20l6 14l6 -14v-20"/><path d="M18 18h4M18 24h4"/>',
  高压灭菌锅: '<rect x="8" y="16" width="32" height="26" rx="4"/><path d="M8 24h32"/><path d="M4 20h4M40 20h4"/>' + circ(24, 9, 5) + '<path d="M24 9l3 -2.5M24 14v2"/><path d="M13 42v3M35 42v3"/>',
  生物安全柜: '<path d="M6 44v-40h36v40"/><path d="M6 10h36"/><path d="M10 14h28v16h-28z"/><path d="M17 17v8M24 17v8M31 17v8"/><path d="M14.5 22.5l2.5 2.5l2.5 -2.5M21.5 22.5l2.5 2.5l2.5 -2.5M28.5 22.5l2.5 2.5l2.5 -2.5"/><path d="M6 34h36M12 34v10M36 34v10"/>',
  分光光度计: '<rect x="3" y="18" width="42" height="22" rx="3"/><path d="M8 24h14v8h-14z"/><rect x="29" y="9" width="7" height="15" rx="1"/><path d="M29 18h7"/>' + circ(31, 33, 1.6) + circ(37, 33, 1.6),
  色谱: '<path d="M5 5v38h38"/><path d="M5 40h4q2 0 3 -14t3 14h5q2 0 3 -26t3 26h4q2 0 3 -8t3 8h5"/>',
  峰: '<path d="M5 5v38h38"/><path d="M5 40h8q4 0 6 -24t6 24h16"/><path d="M40 8l-12 6M30 10l-2 4l4.5 0.5"/>',
  标准曲线: '<path d="M5 5v38h38"/><path d="M9 39l32 -30"/>' + circ(13, 35, 2) + circ(21, 27.5, 2) + circ(29, 20, 2) + circ(37, 12.5, 2),
  苯: '<path d="M24 8l13.86 8v16l-13.86 8l-13.86 -8v-16z"/>' + circ(24, 24, 8),
  电路: '<path d="M21 10h-15v28h36v-28h-15"/><path d="M21 4v12M27 7v6"/>' + circ(24, 38, 5) + '<path d="M20.5 34.5l7 7M27.5 34.5l-7 7"/>',
  导线: '<path d="M8 36c6 0 6 -12 12 -12s6 12 12 12s6 -12 10 -12"/><rect x="2" y="33" width="6" height="6" rx="1"/><path d="M42 24h4"/>',
  万用表: '<rect x="10" y="3" width="28" height="42" rx="3"/><rect x="15" y="8" width="18" height="10" rx="1"/>' + circ(24, 28, 6) + '<path d="M24 28l3.5 -4"/>' + circ(17, 40, 1.6) + circ(24, 40, 1.6) + circ(31, 40, 1.6),
  示波器: '<rect x="3" y="8" width="42" height="30" rx="3"/><rect x="7" y="12" width="26" height="22" rx="1"/><path d="M9 23q2.75 -8 5.5 0t5.5 0t5.5 0t5.5 0"/>' + circ(39, 17, 2) + circ(39, 25, 2) + '<path d="M9 38v4M39 38v4"/>',
  杠杆: '<path d="M4 20l40 10"/><path d="M24 25l-7 15h14z"/><path d="M10 40h28"/><rect x="5" y="9" width="8" height="8" rx="1"/><path d="M40 12v12M37 21l3 3l3 -3"/>',
  弹簧秤: circ(24, 5, 2.5) + '<rect x="17" y="8" width="14" height="26" rx="2"/><path d="M24 10l-4 2l8 3l-8 3l8 3l-8 3l4 2v4"/><path d="M24 34v5a3 3 0 1 0 3 3"/>',
  试剂柜: '<rect x="6" y="4" width="36" height="40" rx="2"/><path d="M24 4v40"/><rect x="10" y="8" width="10" height="16" rx="1"/><rect x="28" y="8" width="10" height="16" rx="1"/><path d="M13 23v-7h4v7M31 23v-7h4v7M14 16v-3h2v3M32 16v-3h2v3"/><path d="M21 30v5M27 30v5"/>',
};

const fromTabler = {
  天平: 'scale', 温度计: 'temperature', 显微镜: 'microscope', 放大镜: 'zoom', 秒表: 'stopwatch',
  口罩: 'face-mask', 灭火器: 'fire-extinguisher', 急救箱: 'first-aid-kit', 危险: 'alert-triangle',
  有毒: 'skull', 易燃: 'flame', 标签: 'tag', 原子: 'atom',
  病毒: 'virus', 电池: 'battery-2', 磁铁: 'magnet', 透镜: 'lens-convex', 光源: 'bulb', 垃圾桶: 'trash',
  说明书: 'book', 插座: 'outlet', 表格: 'table', 图表: 'chart-line',
};

const COLOR = '#000';
const svg48 = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="${COLOR}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`;
const svg24 = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${COLOR}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`;

const made = {};
for (const [h, body] of Object.entries(own)) made[h] = svg48(body);
for (const [h, name] of Object.entries(fromTabler)) {
  const ic = tabler.icons[name];
  if (!ic) throw new Error(`tabler: ${name}`);
  made[h] = svg24(ic.body.replace(/stroke-width="[^"]*"/g, '').replace(/ ?stroke="currentColor"/g, '').replace(/ ?fill="none"/g, '').replace(/<path d="M0 0h24v24H0z"\/>/, '').replace(/^<g[^>]*>|<\/g>$/g, ''));
}
for (const [h, s] of Object.entries(made)) writeFileSync(`${OUT}/${h}.svg`, s);
console.log(Object.keys(made).length, 'gambar');
