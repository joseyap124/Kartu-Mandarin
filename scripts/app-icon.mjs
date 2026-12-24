// Draws the Xiaoka (小卡) app icon and writes every size the web app and the Android app use.
// Run: node scripts/app-icon.mjs   (needs Playwright's Chromium, as the e2e tests do)
//
// The drawing is on a 108×108 canvas, the size of an Android adaptive icon: a launcher shows the
// middle 72×72 and may round it to a circle, so the cards stay inside the 66-unit safe circle.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RES = join(ROOT, 'android/app/src/main/res');
export const INK = '#1b1513';

export function logoSvg({ bg = true, scale = 1 } = {}) {
  const KA = `<path d="M50 13V44"/><path d="M50 28.5H69"/><path d="M15 45.5H85"/><path d="M50 45.5V89"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">
<defs>
 <radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#3a2d29"/><stop offset="1" stop-color="#16110f"/></radialGradient>
 <linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e01a38"/><stop offset="1" stop-color="#b30d27"/></linearGradient>
 <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7c65a"/><stop offset="1" stop-color="#e9a72a"/></linearGradient>
 <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf9"/><stop offset="1" stop-color="#efe7dc"/></linearGradient>
 <filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.8" flood-color="#000" flood-opacity=".45"/></filter>
</defs>
${bg ? '<rect width="108" height="108" fill="url(#bg)"/>' : ''}
<g transform="translate(54 ${56 + 0}) scale(${0.74 * scale}) translate(0 31)">
 <g transform="rotate(-21 0 4)" filter="url(#sh)"><rect x="-19" y="-58" width="38" height="52" rx="6" fill="url(#gold)"/>
  <text x="-10" y="-43" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="10" fill="#7a5513" opacity=".75">kǎ</text></g>
 <g transform="rotate(21 0 4)" filter="url(#sh)"><rect x="-19" y="-58" width="38" height="52" rx="6" fill="url(#paper)"/>
  <g stroke="#c8102e" stroke-opacity=".28" stroke-width=".8" stroke-dasharray="2 2"><path d="M7 -54V-30"/><path d="M-5 -44H17"/></g></g>
 <g filter="url(#sh)"><rect x="-20" y="-62" width="40" height="55" rx="6.5" fill="url(#red)"/>
  <rect x="-20" y="-62" width="40" height="55" rx="6.5" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1"/>
  <g transform="translate(-17 -58.5) scale(.34)" fill="none" stroke-linecap="round" stroke-linejoin="round">
   <g stroke="#fff6ea" stroke-width="11">${KA}</g>
   <path d="M58.5 59.5L68 67.5" stroke="#f7c65a" stroke-width="11"/>
  </g></g>
</g></svg>`;
}

/** The head of Hong Hong in one colour, for the status bar: Android looks only at what is transparent. */
const headSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="28 14 144 144"><mask id="face">
 <g fill="#fff"><path d="M42 96C40 62 68 46 100 46C132 46 160 62 158 96C156 126 130 138 100 138C70 138 44 126 42 96Z"/><path d="M52 86C33 54 42 34 56 36C70 38 80 50 84 64Z"/><path d="M148 86C167 54 158 34 144 36C130 38 120 50 116 64Z"/></g>
 <path d="M53 68C47 54 50 46 57 47C65 48 70 54 72 58Z"/><path d="M147 68C153 54 150 46 143 47C135 48 130 54 128 58Z"/>
 <ellipse cx="75" cy="94" rx="10.5" ry="12.5"/><ellipse cx="125" cy="94" rx="10.5" ry="12.5"/><path d="M88 106Q100 100 112 106Q111 117 100 118Q89 117 88 106Z"/>
 <path d="M87 121Q93.5 130 100 122Q106.5 130 113 121" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></mask>
 <rect width="200" height="200" fill="#fff" mask="url(#face)"/></svg>`;

/** The icon cut to a view box (x y w h of the 108 canvas), optionally rounded or round. */
const view = (svg, box, { radius = 0 } = {}) => svg.replace('viewBox="0 0 108 108"', `viewBox="${box}"`)
  .replace('<defs>', `<defs><clipPath id="shape"><rect x="${box.split(' ')[0]}" y="${box.split(' ')[1]}" width="${box.split(' ')[2]}" height="${box.split(' ')[3]}" rx="${radius}"/></clipPath>`)
  .replace(/(<\/defs>)([\s\S]*)(<\/svg>)/, '$1<g clip-path="url(#shape)">$2</g>$3');

const jobs = [];
const out = (file, size, svg, extra = {}) => jobs.push({ file, size, svg, ...extra });
const full = logoSvg();
const VISIBLE = '18 18 72 72'; // what a launcher shows of an adaptive icon
// Web app
out('web/icons/icon-512.png', 512, view(full, VISIBLE, { radius: 16 }));
out('web/icons/icon-192.png', 192, view(full, VISIBLE, { radius: 16 }));
out('web/icons/icon-maskable-512.png', 512, view(full, '12 12 84 84')); // cards inside the 80% safe zone
out('web/icons/apple-touch-icon.png', 180, view(full, VISIBLE));
out('web/icons/favicon-32.png', 32, view(logoSvg({ scale: 1.12 }), VISIBLE, { radius: 14 }));
// Android: adaptive layers, and the old square and round icons for Android 7 and older
const dens = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, f] of Object.entries(dens)) {
  if (d !== 'ldpi') {
    out(`android/app/src/main/res/drawable-${d}/ic_stat_xiaoka.png`, 24 * f, headSvg()); // named in capacitor.config.json
    out(`android/app/src/main/res/mipmap-${d}/ic_launcher_foreground.png`, 108 * f, logoSvg({ bg: false }));
    out(`android/app/src/main/res/mipmap-${d}/ic_launcher_background.png`, 108 * f, full.replace(/<g transform="translate\(54[\s\S]*<\/g>\s*<\/svg>/, '</svg>'));
  }
  out(`android/app/src/main/res/mipmap-${d}/ic_launcher.png`, 48 * f, view(full, VISIBLE, { radius: 14 }));
  out(`android/app/src/main/res/mipmap-${d}/ic_launcher_round.png`, 48 * f, view(full, VISIBLE, { radius: 36 }));
}
// Splash screens: the icon in the middle of a dark page
const splash = { 'drawable': [320, 480], 'drawable-port-ldpi': [240, 320], 'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800],
  'drawable-port-xhdpi': [720, 1280], 'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920],
  'drawable-land-ldpi': [320, 240], 'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480],
  'drawable-land-xhdpi': [1280, 720], 'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280] };
for (const [d, [w, h]] of Object.entries(splash)) out(`android/app/src/main/res/${d}/splash.png`, [w, h], logoSvg({ bg: false }), { splash: true });

const browser = await chromium.launch();
const page = await browser.newPage();
for (const j of jobs) {
  const [w, h] = Array.isArray(j.size) ? j.size : [j.size, j.size];
  const s = Math.round(Math.min(w, h) * 0.72);
  const html = j.splash
    ? `<body style="margin:0;background:${INK};width:${w}px;height:${h}px;display:grid;place-items:center"><div style="width:${s}px;height:${s}px">${j.svg}</div></body>`
    : `<body style="margin:0;background:transparent"><div style="width:${w}px;height:${h}px">${j.svg}</div></body>`;
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html.replace('<svg ', '<svg width="100%" height="100%" '));
  mkdirSync(dirname(join(ROOT, j.file)), { recursive: true });
  await page.screenshot({ path: join(ROOT, j.file), omitBackground: !j.splash, clip: { x: 0, y: 0, width: w, height: h } });
}
await browser.close();
writeFileSync(join(ROOT, 'web/icons/icon.svg'), full);
console.log(`${jobs.length} icons written.`);
