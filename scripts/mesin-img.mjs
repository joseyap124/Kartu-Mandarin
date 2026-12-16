// Generates web/img/mesin/*.svg: line drawings, one per concrete machinery word.
// Own drawings on a 48 grid (stroke 2.5); a few Tabler icons (MIT, see web/img/mesin/LICENSE-tabler.txt)
// on their 24 grid (stroke 1.25), so all lines look equally thick.
// Run: npm i --no-save @iconify-json/tabler && node scripts/mesin-img.mjs web/img/mesin
// Then give the card the path in its set file: "img": "img/mesin/<hanzi>.svg" (and bump rev).
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const tabler = require('@iconify-json/tabler/icons.json');
const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });

const f = (n) => +n.toFixed(2);
const pt = (cx, cy, r, a) => `${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`;
function gear(cx, cy, ro, ri, n) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI; const s = (2 * Math.PI) / n;
    d += `${i ? 'L' : 'M'}${pt(cx, cy, ri, a)}L${pt(cx, cy, ro, a + s * 0.15)}L${pt(cx, cy, ro, a + s * 0.45)}L${pt(cx, cy, ri, a + s * 0.6)}`;
  }
  return `<path d="${d}Z"/>`;
}
const circ = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const ring = (cx, cy, rs) => rs.map((r) => circ(cx, cy, r)).join('');
const around = (cx, cy, r, n, fn, off = 0) => Array.from({ length: n }, (_, i) => { const a = off + (i / n) * 2 * Math.PI; return fn(f(cx + r * Math.cos(a)), f(cy + r * Math.sin(a)), a); }).join('');
const rot = (deg, inner) => `<g transform="rotate(${deg} 24 24)">${inner}</g>`;
const drop = (x, y) => `<path d="M${x} ${y}q-3 4.5 0 6.5q3 -2 0 -6.5Z"/>`;

const own = {
  // ---- mesin-01: komponen
  齿轮: gear(24, 24, 20, 15.5, 12) + circ(24, 24, 5),
  轴: '<path d="M4 20.5h10v-3h20v3h10v7h-10v3h-20v-3h-10z"/><path d="M18 22.5h12"/>',
  轴承: ring(24, 24, [20, 16, 9, 5]) + around(24, 24, 12.5, 8, (x, y) => circ(x, y, 2.6)),
  螺丝: '<path d="M15 10a9 5 0 0 1 18 0v2h-18z"/><path d="M24 5v3"/><path d="M19 12v22l5 9l5 -9v-22"/><path d="M19 17l10 -3M19 22l10 -3M19 27l10 -3M19 32l10 -3"/>',
  螺栓: '<path d="M13 4h22v9h-22z"/><path d="M20 4v9M28 4v9"/><path d="M19 13v31h10v-31"/><path d="M19 28l10 -3M19 33l10 -3M19 38l10 -3M19 43l10 -3"/>',
  螺母: `<path d="M${around(24, 24, 19, 6, (x, y) => `${x} ${y}L`, Math.PI / 6).slice(0, -1)}Z"/>` + circ(24, 24, 8) + circ(24, 24, 5.5),
  垫圈: '<ellipse cx="24" cy="21" rx="19" ry="9"/><ellipse cx="24" cy="21" rx="7" ry="3.3"/><path d="M5 21v5a19 9 0 0 0 38 0v-5"/>',
  弹簧: '<path d="M24 3v4L35 10L13 14L35 18L13 22L35 26L13 30L35 34L13 38L24 41v4"/>',
  皮带: circ(13, 24, 9) + circ(13, 24, 2) + circ(37, 24, 6) + circ(37, 24, 1.5) + '<path d="M13 15L37 18M13 33L37 30"/>',
  链条: rot(-45, '<rect x="2" y="17" width="20" height="14" rx="7"/><rect x="10" y="22" width="28" height="4" rx="2"/><rect x="26" y="17" width="20" height="14" rx="7"/>'),
  活塞: '<path d="M11 6h26v16h-26z"/><path d="M11 10h26M11 14h26"/>' + circ(24, 20, 2.5) + '<path d="M21.5 21.5L20 37M26.5 21.5L28 37"/>' + circ(24, 40, 5),
  曲轴: '<path d="M3 21h7v6h-7z"/><rect x="10" y="7" width="4" height="24" rx="1"/><path d="M14 9h7v6h-7z"/><rect x="21" y="7" width="4" height="24" rx="1"/><path d="M25 21h4v6h-4z"/><rect x="29" y="17" width="4" height="24" rx="1"/><path d="M33 33h6v6h-6z"/><rect x="39" y="17" width="4" height="24" rx="1"/><path d="M43 21h3v6h-3z"/>',
  阀门: '<path d="M3 27h10M3 37h10M35 27h10M35 37h10"/><path d="M13 24v16M35 24v16"/><path d="M13 27q11 -8 22 0v10q-11 6 -22 0z"/><path d="M24 22v-12"/><ellipse cx="24" cy="9" rx="11" ry="3.5"/>',
  法兰: ring(24, 24, [20, 8]) + around(24, 24, 14, 6, (x, y) => circ(x, y, 2.4), Math.PI / 6),
  联轴器: '<path d="M3 21h11v6h-11zM34 21h11v6h-11z"/><rect x="14" y="11" width="9" height="26" rx="1.5"/><rect x="25" y="11" width="9" height="26" rx="1.5"/><path d="M12 15h24M12 33h24"/>',
  密封圈: ring(24, 24, [20, 13.5]),
  滑轮: '<path d="M24 3v6M17 9h14"/>' + circ(24, 19, 9) + circ(24, 19, 2) + '<path d="M15 19v25M33 19v14"/><rect x="28" y="33" width="10" height="10" rx="1"/>',
  减速器: '<rect x="7" y="9" width="34" height="30" rx="3"/><path d="M1 18h6M41 30h6"/>' + gear(17, 18, 6, 4.5, 8) + gear(28.5, 28, 9.5, 7.5, 12),
  // ---- mesin-02: alat
  螺丝刀: rot(-45, '<rect x="27" y="17" width="18" height="14" rx="5"/><path d="M31 21v6M35 21v6M39 21v6"/><path d="M23 20h4v8h-4z"/><path d="M8 22.5h15v3h-15z"/><path d="M8 22.5l-4 1.5l4 1.5"/>'),
  钳子: '<path d="M20 4q-2 8 2 15M28 4q2 8 -2 15"/>' + circ(24, 21, 3) + '<path d="M21.5 23.5q-7 9 -8 21M26.5 23.5q7 9 8 21"/><path d="M22 8h-1M27 8h-1"/>',
  锉刀: rot(-35, '<rect x="3" y="20" width="28" height="8" rx="1"/><path d="M7 20l-3 8M12 20l-3 8M17 20l-3 8M22 20l-3 8M27 20l-3 8M31 21l-2 7"/><path d="M31 24h3"/><rect x="34" y="19" width="12" height="10" rx="4"/>'),
  钻头: '<path d="M20 3h8v14h-8z"/><path d="M20 17v23M28 17v23"/><path d="M20 22l8 -4M20 28l8 -4M20 34l8 -4M20 40l8 -4"/><path d="M20 40l4 6l4 -6"/>',
  卡尺: '<rect x="3" y="10" width="42" height="6" rx="1"/><path d="M9 10v2M13 10v2M17 10v2M21 10v2M25 10v2M29 10v2M33 10v2M37 10v2M41 10v2"/><path d="M5 16v18l6 6v-24"/><rect x="18" y="7" width="12" height="12" rx="1.5"/><path d="M22 19v15l-6 6v-21"/><path d="M5 10v-6h4v6M22 7v-3"/>',
  千分尺: '<path d="M9 9v19a10 10 0 0 0 20 0v-12"/><path d="M9 9h5v4h-5"/><path d="M17 9.5h11v3h-11z"/><rect x="28" y="6" width="7" height="10"/><rect x="35" y="5" width="8" height="12" rx="1"/><path d="M37 5v12M39 5v12M41 5v12"/><rect x="43" y="8" width="3" height="6"/>',
  卷尺: '<rect x="4" y="8" width="30" height="30" rx="7"/>' + circ(19, 23, 6) + circ(19, 23, 1.5) + '<path d="M34 32h11v5h-4"/><path d="M38 32v2M42 32v2"/>',
  砂轮: ring(22, 24, [18, 7, 3]) + '<path d="M36 34l7 4M38 29l8 1M33 38l4 6M40 37l4 7"/>',
  台虎钳: '<path d="M3 42h34v4h-34z"/><path d="M6 14h11v28h-11z"/><path d="M22 14h11v28h-11z"/><path d="M17 16h5"/><path d="M33 23h10v3h-10z"/><path d="M43 15v18"/>' + circ(43, 15, 1.5) + circ(43, 33, 1.5),
  千斤顶: '<rect x="14" y="20" width="16" height="20" rx="2"/><path d="M9 40h28v4h-28z"/><path d="M18 20v-8h8v8"/><path d="M15 9h14v3h-14z"/><rect x="30" y="27" width="4" height="10"/><path d="M32 27l12 -8"/>',
  润滑油: '<path d="M6 42h24l-3 -18h-18z"/><path d="M14 24v-4h8v4"/><path d="M27 28L43 14"/><path d="M6 32q-5 -4 0 -10"/>' + drop(43, 18),
  // ---- mesin-03: proses dan mesin perkakas
  车床: '<path d="M3 30h42v5h-42z"/><path d="M7 35v9M41 35v9"/><rect x="4" y="12" width="10" height="18" rx="1"/><path d="M14 16h4v10h-4z"/><path d="M18 19.5h17v3h-17z"/><path d="M35 21l2 0"/><rect x="37" y="16" width="7" height="14" rx="1"/><path d="M24 30v-5h6v5"/><path d="M26 25l1 -2.5l1 2.5"/>',
  钻床: '<path d="M6 41h32v4h-32z"/><path d="M30 41v-33h4v33"/><rect x="8" y="5" width="26" height="11" rx="2"/><path d="M18 16v9"/><path d="M16.5 25l1.5 5l1.5 -5"/><path d="M9 32h21v3h-21z"/><path d="M34 11l9 5"/>',
  焊接: '<path d="M3 42h42"/><path d="M8 42q3 -4 6 0q3 -4 6 0"/><path d="M34 4l9 7l-12 16l-7 -5z"/><path d="M26 25L20 34"/><path d="M20 34l-7 -3M20 34l-7 3M20 34l-2 -7M20 34l5 -3"/>',
  铸造: '<path d="M4 12L20 7L24 19L10 24Z"/><path d="M12 9.5L8 3M20 7l6 -2"/><path d="M24 19q4 2 5 11"/><path d="M18 30h26v13h-26z"/><path d="M26 30v-3h6v3"/><path d="M18 36h26"/>',
  锻造: '<path d="M4 16H33Q41 16 45 12Q43 22 33 22H29V29H35V36H11V29H17V22Q7 22 4 16Z"/><path d="M11 36h24v4h-24z"/><path d="M22 10l2 -5M27 11l4 -4M17 11l-3 -4"/>',
  图纸: '<rect x="5" y="5" width="38" height="38" rx="2"/><rect x="11" y="11" width="18" height="14"/>' + circ(20, 18, 3.5) + '<path d="M11 31h18M11 29v4M29 29v4"/><path d="M33 33h10M33 33v10"/>',
  // ---- mesin-04: mesin penggerak
  电动机: '<rect x="6" y="12" width="28" height="24" rx="4"/><path d="M12 12v24M17 12v24M22 12v24M27 12v24"/><path d="M34 17h4v14h-4z"/><path d="M38 22.5h8v3h-8z"/><path d="M10 36l-3 7h10l-2 -7M31 36l2 7h-10l2 -7"/><rect x="16" y="6" width="10" height="6" rx="1"/>',
  气缸: '<rect x="13" y="10" width="22" height="30" rx="1"/><path d="M13 15h-6M13 20h-6M13 25h-6M13 30h-6M13 35h-6M35 15h6M35 20h6M35 25h6M35 30h6M35 35h6"/><path d="M18 10v30M30 10v30"/><path d="M24 10v-5"/>' + circ(24, 4, 1.5) + '<path d="M18 26h12"/>',
  泵: circ(20, 28, 12) + circ(20, 28, 4) + '<path d="M28 19V7h9v12"/><path d="M26 7h13"/><path d="M8 44h26"/><path d="M14 40l-2 4M26 40l2 4"/><path d="M20 24q5 -3 7 2M24 28q1 6 -4 6M16 30q-4 -3 0 -7"/>',
  涡轮: ring(24, 24, [20, 5]) + around(24, 24, 0, 8, (x, y, a) => `<path d="M${pt(24, 24, 5, a)}Q${pt(24, 24, 13, a + 0.65)} ${pt(24, 24, 20, a + 0.3)}"/>`),
  散热器: '<rect x="6" y="11" width="36" height="28" rx="2"/><path d="M6 15h36M6 35h36"/><path d="M11 15v20M15 15v20M19 15v20M23 15v20M27 15v20M31 15v20M35 15v20M39 15v20"/><path d="M24 11v-4h4v4"/><path d="M6 19h-4M42 31h4"/>',
  排气管: '<path d="M3 26h8M3 32h8"/><rect x="11" y="21" width="22" height="16" rx="8"/><path d="M33 27h7v4h-7"/><path d="M43 26q3 -3 0 -6q-3 -3 0 -6"/>',
  // ---- mesin-05: perawatan dan K3
  漏油: '<path d="M3 14h14M3 24h14M31 14h14M31 24h14"/><rect x="17" y="10" width="14" height="18" rx="2"/>' + drop(24, 31) + drop(24, 40),
  安全帽: '<path d="M7 33a17 17 0 0 1 34 0"/><path d="M3 33h42v4h-42z"/><path d="M20 33v-15a4 4 0 0 1 8 0v15"/>',
  // ---- added for concrete words of mesin-03 … mesin-10
  按钮: '<rect x="5" y="5" width="38" height="38" rx="4"/>' + circ(24, 24, 12) + circ(24, 24, 8),
  急停按钮: '<path d="M8 22a16 12 0 0 1 32 0z"/><path d="M19 22v8h10v-8"/><path d="M8 30h32v9h-32z"/><path d="M14 34.5h20"/>',
  开关: '<rect x="11" y="4" width="26" height="40" rx="3"/><rect x="18" y="12" width="12" height="24" rx="2"/><path d="M18 24h12"/><path d="M21 16h6"/>',
  控制柜: '<rect x="8" y="3" width="32" height="40" rx="2"/><rect x="13" y="8" width="22" height="10" rx="1"/>' + circ(16, 25, 2.2) + circ(24, 25, 2.2) + circ(32, 25, 2.2) + circ(16, 33, 2.2) + circ(24, 33, 2.2) + '<path d="M34 31v5M12 43v3M36 43v3"/>',
  电缆: circ(24, 24, 19) + circ(24, 16, 5) + circ(17, 28, 5) + circ(31, 28, 5),
  保险丝: '<rect x="12" y="17" width="24" height="14" rx="2"/><path d="M6 17h6v14h-6zM36 17h6v14h-6z"/><path d="M12 24q6 -5 12 0t12 0"/><path d="M2 24h4M42 24h4"/>',
  指示灯: '<path d="M14 24a10 10 0 0 1 20 0v6h-20z"/><path d="M24 4v4M11 9l3 3M37 9l-3 3"/><rect x="11" y="30" width="26" height="6" rx="1"/><path d="M16 36v6M32 36v6"/>',
  油缸: '<rect x="4" y="16" width="26" height="16" rx="2"/><path d="M30 21h10M30 27h10"/>' + circ(42.5, 24, 3) + '<path d="M9 16v-5M25 16v-5M6 11h6M22 11h6"/>',
  油箱: '<rect x="5" y="14" width="38" height="28" rx="3"/><path d="M11 14v-5h8v5"/><path d="M9 9h12"/><rect x="34" y="19" width="5" height="18" rx="2.5"/><path d="M34 29h5"/><path d="M10 42v3M38 42v3"/>',
  油管: '<path d="M6 12q0 27 18 27t18 -27"/><path d="M11 12q0 21 13 21t13 -21"/><rect x="4" y="6" width="9" height="6" rx="1"/><rect x="35" y="6" width="9" height="6" rx="1"/>',
  气管: circ(22, 24, 17) + circ(22, 24, 11) + circ(22, 24, 5) + '<path d="M39 24h6"/>',
  接头: '<path d="M3 20h9v8h-9M45 20h-9v8h9"/><rect x="12" y="14" width="24" height="20" rx="1"/><path d="M12 20h24M12 28h24"/>',
  储气罐: '<path d="M14 10a10 6 0 0 1 20 0v28a10 6 0 0 1 -20 0z"/><path d="M34 20h3"/>' + circ(40.5, 20, 3.5) + '<path d="M16 42l-3 4M32 42l3 4"/>',
  空压机: '<path d="M10 28h28a6 6 0 0 1 0 12h-28a6 6 0 0 1 0 -12z"/>' + circ(12, 43.5, 2.5) + circ(36, 43.5, 2.5) + '<rect x="9" y="12" width="15" height="11" rx="2"/><path d="M28 23v-9h7v9"/><path d="M26 14h11"/><path d="M14 23v5M33 23v5"/>',
  钢板: '<path d="M4 26l14 -10h26l-14 10z"/><path d="M4 26v6h26v-6M30 32l14 -10v-6"/>',
  钢管: circ(15, 31, 9) + circ(15, 31, 5.5) + circ(33, 31, 9) + circ(33, 31, 5.5) + circ(24, 15.5, 9) + circ(24, 15.5, 5.5),
  直径: circ(24, 24, 18) + '<path d="M8 24h32"/><path d="M12 20.5l-4 3.5l4 3.5M36 20.5l4 3.5l-4 3.5"/>',
  半径: circ(24, 24, 18) + circ(24, 24, 1.2) + '<path d="M24 24l13 -12.5"/><path d="M32 11.5l5 0l-0.5 5"/>',
  孔: '<rect x="4" y="10" width="40" height="28" rx="2"/>' + circ(15, 24, 5) + circ(33, 24, 5) + '<path d="M15 15v18M7 24h16M33 15v18M25 24h16" stroke-width="1.2" stroke-dasharray="4 2 1 2"/>',
  螺纹: '<path d="M4 16h40M4 32h40"/><path d="M8 16l4 16M15 16l4 16M22 16l4 16M29 16l4 16M36 16l4 16"/>',
  中心线: circ(24, 24, 14) + '<path d="M4 24h40M24 4v40" stroke-width="1.5" stroke-dasharray="8 3 2 3"/>',
  托盘: '<rect x="4" y="15" width="40" height="6" rx="1"/><rect x="5" y="21" width="7" height="8"/><rect x="20.5" y="21" width="7" height="8"/><rect x="36" y="21" width="7" height="8"/><rect x="4" y="29" width="40" height="5" rx="1"/>',
  生产线: '<path d="M8 30h32a4 4 0 0 1 0 8h-32a4 4 0 0 1 0 -8z"/>' + circ(8, 34, 1.8) + circ(24, 34, 1.8) + circ(40, 34, 1.8) + '<rect x="10" y="20" width="9" height="10"/><rect x="28" y="20" width="9" height="10"/><path d="M12 38v7M36 38v7"/><path d="M17 11h14M28 8l3 3l-3 3"/>',
};

const fromTabler = {
  工具: 'tools', 扳手: 'tool', 锤子: 'hammer', 电钻: 'hammer-drill',
  发动机: 'engine', 变速箱: 'manual-gearbox', 燃油: 'gas-station', 车间: 'building-factory-2',
  压力表: 'gauge', 过滤器: 'filter', 叉车: 'forklift', 吊车: 'crane', 仓库: 'building-warehouse', 角度: 'angle',
};
// Synonyms that share a picture.
const same = { 马达: '电动机', 电机: '电动机', 柴油机: '发动机', 压缩机: '空压机' };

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
for (const [h, to] of Object.entries(same)) made[h] = made[to];
for (const [h, s] of Object.entries(made)) writeFileSync(`${OUT}/${h}.svg`, s);
console.log(Object.keys(made).length, 'gambar');
