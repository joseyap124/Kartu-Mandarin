// Draws the Xiaoka (小卡) app icon and writes every size the web app and the Android app use.
// Run: node scripts/app-icon.mjs   (needs Playwright's Chromium, as the e2e tests do)
//
// Hong Hong, the mascot, looks over a red card with 清 on gold. The drawing is on a 108×108 canvas, the size of an
// Android adaptive icon: a launcher shows the middle 72×72 and may round it to a circle, so the ears and 清 stay
// inside that circle (KEEP) and the card runs off the lower edge.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RES = 'android/app/src/main/res';
const INK = '#1b1513'; // the page behind the icon while the app starts
const KEEP = 0.95; // drawn a little smaller where a launcher cuts the icon to its own shape

// 清 in the heaviest weight of Noto Sans SC (SIL Open Font License, web/fonts/OFL-noto-sans-sc.txt), in a 100×100 box
const QING = 'M47 60.6H80.1V70.7H47ZM32.1 6.6H95.1V17.2H32.1ZM35.2 20.1H92V30H35.2ZM28.4 32.9H99.8V43.6H28.4ZM46.6 74.1H79.8V84.6H46.6ZM35.6 46.5H79.3V57.5H49.7V100H35.6ZM77.5 46.5H91.9V85.9Q91.9 90.7 90.8 93.5Q89.7 96.3 86.4 97.8Q83.3 99.4 79.1 99.7Q75 100 69.5 100Q69.1 97.2 68 93.4Q66.8 89.7 65.5 87.1Q68.3 87.3 71.4 87.3Q74.6 87.3 75.6 87.3Q76.7 87.3 77.1 86.9Q77.5 86.6 77.5 85.6ZM55.7 0H70.8V36.4H55.7ZM5.1 12.9 14.2 2.4Q16.9 3.8 20.2 5.6Q23.4 7.5 26.4 9.5Q29.4 11.4 31.3 13.1L21.7 24.8Q20.1 23 17.2 20.9Q14.3 18.8 11.1 16.6Q8 14.5 5.1 12.9ZM0.2 39.5 8.8 28.7Q11.9 30 15.4 32Q18.9 33.9 22.2 35.9Q25.4 37.9 27.5 39.7L18.3 51.8Q16.5 49.9 13.4 47.7Q10.3 45.5 6.8 43.3Q3.3 41.2 0.2 39.5ZM3.8 88.3Q6 84.3 8.5 79Q11 73.7 13.7 67.7Q16.3 61.7 18.6 55.6L31 64.5Q29.1 70 26.9 75.5Q24.7 81.1 22.4 86.5Q20.2 91.9 17.8 97.2Z';
// The head is the one of web/lib/hong.js in a 200×200 box, with larger eyes and paws for small sizes
const HEAD = 'M42 96C40 62 68 46 100 46C132 46 160 62 158 96C156 126 130 138 100 138C70 138 44 126 42 96Z';
const EARS = ['M52 86C33 54 42 34 56 36C70 38 80 50 84 64Z', 'M148 86C167 54 158 34 144 36C130 38 120 50 116 64Z'];
const EYE = '#2a1108', CREAM = '#fff3e4';
const eye = (x) => `<g transform="translate(${x} 98)"><ellipse rx="10" ry="12" fill="${EYE}"/><circle cx="-3" cy="-4.4" r="4" fill="#fff"/><circle cx="3.4" cy="4.6" r="1.9" fill="#fff" opacity=".9"/></g>`;
const FACE = `<path d="${EARS[0]}" fill="${CREAM}"/><path d="M52 70C46 54 50 46 57 47C65 48 70 55 72 61Z" fill="#7a3417"/>
 <path d="${EARS[1]}" fill="${CREAM}"/><path d="M148 70C154 54 150 46 143 47C135 48 130 55 128 61Z" fill="#7a3417"/>
 <path d="${HEAD}" fill="url(#fur)"/>
 <g clip-path="url(#head)"><path d="M36 92C52 86 70 96 72 112C74 126 66 138 54 140H30Z" fill="${CREAM}"/><path d="M164 92C148 86 130 96 128 112C126 126 134 138 146 140H170Z" fill="${CREAM}"/>
  <path d="M71 106Q76 124 65 142H83L90 112Z" fill="#a8481a"/><path d="M129 106Q124 124 135 142H117L110 112Z" fill="#a8481a"/></g>
 <ellipse cx="100" cy="119" rx="24" ry="18" fill="${CREAM}"/>
 <g fill="${CREAM}"><ellipse cx="77" cy="74.5" rx="11" ry="6.5" transform="rotate(-22 77 74.5)"/><ellipse cx="123" cy="74.5" rx="11" ry="6.5" transform="rotate(22 123 74.5)"/></g>
 ${eye(76)}${eye(124)}<path d="M91 107Q100 102 109 107Q108 116 100 117Q92 116 91 107Z" fill="${EYE}"/>
 <path d="M89 120.5Q94.8 128 100 120.5Q105.2 128 111 120.5" fill="none" stroke="${EYE}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`;
const DEFS = `<defs>
 <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f9cf6d"/><stop offset="1" stop-color="#efab2c"/></linearGradient>
 <linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e01a38"/><stop offset="1" stop-color="#b30d27"/></linearGradient>
 <linearGradient id="fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f08a45"/><stop offset="1" stop-color="#d05c22"/></linearGradient>
 <clipPath id="head"><path d="${HEAD}"/></clipPath>
 <filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1.4" stdDeviation="1.6" flood-color="#000" flood-opacity=".38"/></filter>
</defs>`;
const GOLD = '<rect width="108" height="108" fill="url(#gold)"/>';
const svg = (inner, defs = DEFS) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">${defs}${inner}</svg>`;
const smaller = (inner, k) => k === 1 ? inner : `<g transform="translate(54 54) scale(${k}) translate(-54 -54)">${inner}</g>`;
/** Places something drawn around (100, 92) of the 200 box. */
const headAt = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s}) translate(-100 -92)">${inner}</g>`;
const qing = (fill) => `<path transform="translate(54 73.2) scale(.285) translate(-50 -50)" d="${QING}" fill="${fill}"/>`;
const CARD = { x: 27, y: 54.5, width: 54, height: 66, rx: 6.5 };
/** The card (or a paw), grown by d on every side. */
const box = ({ x, y, width, height, rx }, attrs, d = 0) => `<rect x="${x - d}" y="${y - d}" width="${width + 2 * d}" height="${height + 2 * d}" rx="${rx + d}" ${attrs}/>`;
const PAWS = [34.5, 73.5].map((x) => ({ x: x - 5.2, y: 50.9, width: 10.4, height: 9.8, rx: 4.9 }));

/** Hong Hong looking over the card, without the background. */
const PICTURE = `<g filter="url(#sh)">${headAt(54, 48.5, 0.43, FACE)}</g><g filter="url(#sh)">${box(CARD, 'fill="url(#red)"')}</g>${qing('#fff6ea')}
${PAWS.map((p) => `${box(p, 'fill="#4a2212"')}<path d="M${p.x + 3.5} 57.3v1.9M${p.x + 6.9} 57.3v1.9" stroke="#7a4a30" stroke-width=".9" stroke-linecap="round"/>`).join('')}`;

/** One colour for launchers that tint their icons (Android 13): only what is transparent counts. */
const MONO = svg(`<mask id="one">${smaller(`${headAt(54, 48.5, 0.43, `<g fill="#fff"><path d="${HEAD}"/><path d="${EARS[0]}"/><path d="${EARS[1]}"/></g>
 <path d="M52 70C46 54 50 46 57 47C65 48 70 55 72 61Z"/><path d="M148 70C154 54 150 46 143 47C135 48 130 55 128 61Z"/><ellipse cx="76" cy="96" rx="10" ry="12"/><ellipse cx="124" cy="96" rx="10" ry="12"/>`)}
 ${box(CARD, '', 2.4)}${box(CARD, 'fill="#fff"')}${qing('#000')}${PAWS.map((p) => box(p, '', 1.8) + box(p, 'fill="#fff"')).join('')}`, KEEP)}</mask><rect width="108" height="108" fill="#fff" mask="url(#one)"/>`, '');

/** The head in one colour for the status bar, where only the shape counts as well. */
const HEAD_ONLY = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="28 14 144 144"><mask id="face">
 <g fill="#fff"><path d="${HEAD}"/><path d="${EARS[0]}"/><path d="${EARS[1]}"/></g>
 <path d="M53 68C47 54 50 46 57 47C65 48 70 54 72 58Z"/><path d="M147 68C153 54 150 46 143 47C135 48 130 54 128 58Z"/>
 <ellipse cx="75" cy="94" rx="10.5" ry="12.5"/><ellipse cx="125" cy="94" rx="10.5" ry="12.5"/><path d="M88 106Q100 100 112 106Q111 117 100 118Q89 117 88 106Z"/>
 <path d="M87 121Q93.5 130 100 122Q106.5 130 113 121" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></mask>
 <rect width="200" height="200" fill="#fff" mask="url(#face)"/></svg>`;

/** The icon cut to a view box (x y w h of the 108 canvas), optionally rounded or round. */
const view = (svg, box, { radius = 0 } = {}) => svg.replace('viewBox="0 0 108 108"', `viewBox="${box}"`)
  .replace('<defs>', `<defs><clipPath id="shape"><rect x="${box.split(' ')[0]}" y="${box.split(' ')[1]}" width="${box.split(' ')[2]}" height="${box.split(' ')[3]}" rx="${radius}"/></clipPath>`)
  .replace(/(<\/defs>)([\s\S]*)(<\/svg>)/, '$1<g clip-path="url(#shape)">$2</g>$3');

const jobs = [];
const out = (file, size, picture, extra = {}) => jobs.push({ file, size, svg: picture, ...extra });
const full = svg(GOLD + PICTURE), kept = svg(GOLD + smaller(PICTURE, KEEP));
const VISIBLE = '18 18 72 72'; // what a launcher shows of an adaptive icon
// Web app
out('web/icons/icon-512.png', 512, view(full, VISIBLE, { radius: 16 }));
out('web/icons/icon-192.png', 192, view(full, VISIBLE, { radius: 16 }));
out('web/icons/icon-maskable-512.png', 512, view(kept, '9 9 90 90')); // the 72 circle is its 80% safe zone
out('web/icons/apple-touch-icon.png', 180, view(full, VISIBLE));
out('web/icons/favicon-32.png', 32, view(svg(GOLD + headAt(54, 55, 0.54, FACE)), VISIBLE, { radius: 14 })); // too small for the card
// Android: adaptive layers, and the old square and round icons for Android 7 and older
const dens = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, f] of Object.entries(dens)) {
  if (d !== 'ldpi') {
    out(`${RES}/drawable-${d}/ic_stat_xiaoka.png`, 24 * f, HEAD_ONLY); // named in capacitor.config.json
    out(`${RES}/mipmap-${d}/ic_launcher_foreground.png`, 108 * f, svg(smaller(PICTURE, KEEP)));
    out(`${RES}/mipmap-${d}/ic_launcher_background.png`, 108 * f, svg(GOLD));
    out(`${RES}/mipmap-${d}/ic_launcher_monochrome.png`, 108 * f, MONO);
  }
  out(`${RES}/mipmap-${d}/ic_launcher.png`, 48 * f, view(full, VISIBLE, { radius: 14 }));
  out(`${RES}/mipmap-${d}/ic_launcher_round.png`, 48 * f, view(kept, VISIBLE, { radius: 36 }));
}
// Splash screens: the icon in the middle of a dark page
const splash = { 'drawable': [320, 480], 'drawable-port-ldpi': [240, 320], 'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800],
  'drawable-port-xhdpi': [720, 1280], 'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920],
  'drawable-land-ldpi': [320, 240], 'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480],
  'drawable-land-xhdpi': [1280, 720], 'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280] };
for (const [d, [w, h]] of Object.entries(splash)) out(`${RES}/${d}/splash.png`, [w, h], view(full, VISIBLE, { radius: 16 }), { splash: true });

const browser = await chromium.launch();
const page = await browser.newPage();
for (const j of jobs) {
  const [w, h] = Array.isArray(j.size) ? j.size : [j.size, j.size];
  const s = Math.round(Math.min(w, h) * 0.34);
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
