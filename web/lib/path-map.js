// The map of the tab Belajar: the scenery behind it, one for each level, the way from chapter to chapter, and the discs
// that stand on it. A level is a year: the scenery goes from spring to winter along the way. Everything is drawn for this
// app; the colours are the --p-… of learn.css, by season, a day in the light theme and an evening with lit windows in the
// dark one. Screen and taps: babView in app.js.
import { picture } from './places.js';
import { pixelOn } from './pixel.js';

/* ---------- scenery: box 420 × 900, wider to both sides for a wide window ---------- */

const g = (x, y, s, inside, r = 0) => `<g transform="translate(${x} ${y})${r ? ` rotate(${r})` : ''}${s !== 1 ? ` scale(${s})` : ''}">${inside}</g>`;
const tower = (x, y, s = 1) => g(x, y, s, '<path d="M-17 34V4H17V34Z" fill="var(--p-wall)"/><path d="M-20 5V-6H-12V-1H-4V-6H4V-1H12V-6H20V5Z" fill="var(--p-wall2)"/><path class="lit" d="M-9 24V15A4 4 0 0 1 -1 15V24ZM3 24V15A4 4 0 0 1 11 15V24Z"/>');
const lantern = (x, y, s = 1, d = 0) => g(x, y, s, `<g class="swing" style="animation-delay:${d}s"><path d="M0 -26V0" stroke="var(--p-cord)" stroke-width="2"/><circle class="glow" cy="17" r="34"/><rect x="-9" y="-2" width="18" height="6" rx="2" fill="#e7a93a"/><ellipse cy="17" rx="21" ry="16" fill="#c8102e"/><path d="M-9 2.5Q-15 17 -9 31.5M9 2.5Q15 17 9 31.5M0 1V33" stroke="#8d0a20" stroke-width="1.8" fill="none"/><rect x="-9" y="30" width="18" height="6" rx="2" fill="#e7a93a"/><path d="M-4 36V50M0 36V54M4 36V50" stroke="#e7a93a" stroke-width="2" stroke-linecap="round"/></g>`);
const cloud = (x, y, s, d) => g(x, y, s, `<path class="drift" style="animation-delay:${d}s" d="M0 26H92A13 13 0 0 0 92 0A16 16 0 0 0 66 -8A20 20 0 0 0 32 -10A15 15 0 0 0 14 4A11 11 0 0 0 0 26Z" fill="var(--p-cloud)"/>`);
const many = (n, f) => Array.from({ length: Math.max(0, Math.floor(n)) }, (_, i) => f(i)).join('');
/** The roof of an old house in a Beijing lane, from the front. */
const roof = (x, y, w, lit = false) => g(x, y, 1, `<path d="M10 40H${w - 10}V130H10Z" fill="var(--p-house)"/>${many((w - 40) / 38, (i) => `<path class="${lit || i % 2 ? 'lit' : 'unlit'}" d="M${26 + i * 38} 58h20v26h-20Z"/><path d="M${36 + i * 38} 58v26M${26 + i * 38} 71h20" stroke="var(--p-house2)" stroke-width="2.5"/>`)}
  <path d="M-12 42Q8 36 20 4H${w - 20}Q${w - 8} 36 ${w + 12} 42Z" fill="var(--p-roof)"/>${many((w - 30) / 13, (i) => `<path d="M${23 + i * 13} 8V40" stroke="var(--p-roof2)" stroke-width="3" opacity=".7"/>`)}<path d="M14 5Q${w / 2} -1 ${w - 14} 5" stroke="var(--p-ridge)" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M-12 42H${w + 12}" stroke="var(--p-ridge)" stroke-width="5" stroke-linecap="round"/>`);
const layer = (d, n) => `<path d="${d}V900H-900Z" fill="var(--p-g${n})"/>`;
/** A house of the city: a block with rows of windows, some of them lit. */
const block = (x, y, w, h, n) => g(x, y, 1, `<path d="M0 0H${w}V${h}H0Z" fill="var(--p-b${n})"/>${`<path class="snow" d="M-1 0H${w + 1}" stroke="var(--p-ridge)" stroke-width="6" stroke-linecap="round"/>`}${many(h / 24 - 1, (r) => many(w / 16 - 0.6, (c) => `<path class="${(r * 5 + c * 3 + w) % 4 ? 'unlit' : 'lit'}" d="M${9 + c * 16} ${14 + r * 24}h8v12h-8Z"/>`))}`);
const pine = (x, y, s = 1, r = 0) => g(x, y, s, '<path d="M0 0Q-3 -16 4 -34" stroke="var(--p-cord)" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-22 -14Q0 -30 22 -14Q2 -19 -22 -14ZM-14 -27Q6 -43 28 -28Q8 -32 -14 -27ZM-8 -40Q6 -52 18 -41Q6 -44 -8 -40Z" fill="var(--p-tree)" stroke="var(--p-tree)" stroke-width="6" stroke-linejoin="round"/>', r);
/** A tree of the season: in blossom, green, in autumn leaves, bare under snow (learn.css shows its crown or its snow). */
const CROWN = [[-36, -160, 34, 1], [8, -186, 40, 0], [52, -154, 34, 1], [-60, -112, 28, 0], [70, -112, 24, 0], [4, -140, 38, 2], [-24, -196, 26, 2], [40, -190, 24, 2]];
const DOTS = [[-62, -118], [-48, -168], [-40, -140], [-22, -206], [-14, -170], [-4, -130], [6, -204], [14, -160], [28, -182], [34, -136], [48, -168], [60, -146], [66, -112], [-68, -104], [22, -120], [-28, -112]];
const tree = (x, y, s = 1, flip = 1) => g(x, y, s, `<g transform="scale(${flip} 1)"><path d="M-9 0C-5 -40 -8 -66 -2 -100C0 -120 -14 -140 -30 -156M-3 -92C8 -120 26 -134 46 -146M-4 -60C-20 -78 -34 -84 -48 -88M0 -116C6 -140 4 -160 2 -178" fill="none" stroke="var(--p-trunk)" stroke-width="10" stroke-linecap="round"/><path d="M-9 0C-5 -40 -8 -66 -2 -100" stroke="var(--p-trunk)" stroke-width="16" stroke-linecap="round" fill="none"/>
  <path class="snow" d="M-30 -162C-18 -150 -12 -140 -8 -128M46 -152C30 -142 14 -130 6 -112M-48 -94C-34 -90 -22 -84 -12 -74M2 -184V-160" fill="none" stroke="var(--p-ridge)" stroke-width="5" stroke-linecap="round"/><g class="crown">${CROWN.map(([a, b, r, n]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="var(--p-c${n})"/>`).join('')}${DOTS.map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="${2.6 + (i % 4) * 0.8}" fill="var(--p-c3)"/>`).join('')}</g></g>`);
/** A pagoda of `n` storeys. */
const pagoda = (x, y, s, n) => g(x, y, s, many(n, (i) => { const w = 46 - i * 5; const top = -34 * (i + 1); return `<path d="M${-w + 8} ${top + 34}V${top + 8}H${w - 8}V${top + 34}Z" fill="var(--p-wall)"/><path class="lit" d="M-6 ${top + 34}V${top + 20}A6 6 0 0 1 6 ${top + 20}V${top + 34}Z"/><path d="M${-w - 4} ${top + 10}Q${-w + 6} ${top + 6} ${-w + 10} ${top - 2}H${w - 10}Q${w - 6} ${top + 6} ${w + 4} ${top + 10}Z" fill="var(--p-roof)"/>`; }) + `<path d="M-14 ${-34 * n - 2}Q0 ${-34 * n - 10} 0 ${-34 * n - 34}Q0 ${-34 * n - 10} 14 ${-34 * n - 2}Z" fill="var(--p-ridge)"/>`);
const river = (y, d = '') => `<path d="M-900 ${y}H1320V900H-900Z" fill="var(--p-water)"/><path class="drift" d="M-300 ${y + 26}h90M-40 ${y + 40}h120M190 ${y + 22}h70M320 ${y + 50}h110M20 ${y + 78}h80M560 ${y + 34}h120M-560 ${y + 52}h110M800 ${y + 60}h90" stroke="var(--p-shine)" stroke-width="4" stroke-linecap="round"/>${d}`;
/** A steep hill as they stand along the river Li. */
const karst = (x, y, w, h, n) => `<path d="M${x - w} ${y}C${x - w * 0.8} ${y - h * 0.5} ${x - w * 0.55} ${y - h} ${x} ${y - h}C${x + w * 0.5} ${y - h} ${x + w * 0.75} ${y - h * 0.45} ${x + w} ${y}Z" fill="var(--p-g${n})"/>`;
/** A pillar of rock with a pine on it, as in the mountains of Zhangjiajie. */
const pillar = (x, y, w, h, n) => `<path d="M${x - w} 900L${x - w * 0.86} ${y + h * 0.4}L${x - w * 0.96} ${y + h * 0.2}L${x - w * 0.7} ${y + 6}Q${x} ${y - 12} ${x + w * 0.74} ${y + 4}L${x + w * 0.9} ${y + h * 0.26}L${x + w * 0.8} ${y + h * 0.5}L${x + w} 900Z" fill="var(--p-g${n})"/><path d="M${x - w * 0.3} ${y + h * 0.16}L${x - w * 0.36} ${y + h * 0.7}M${x + w * 0.3} ${y + h * 0.1}L${x + w * 0.24} ${y + h * 0.5}" stroke="var(--p-g3)" stroke-width="3" opacity=".35" stroke-linecap="round"/>${pine(x - w * 0.2, y + 2, Math.min(1.1, w / 46))}`;
/** A farmhouse with a grey roof. */
const farm = (x, y, s = 1) => g(x, y, s, '<path d="M-34 0V-30H34V0Z" fill="var(--p-house)"/><path class="lit" d="M-20 -8V-22H-6V-8ZM8 0V-20H22V0Z"/><path d="M-44 -28Q-32 -34 -26 -52H26Q32 -34 44 -28Z" fill="var(--p-roof)"/><path d="M-30 -52H30" stroke="var(--p-ridge)" stroke-width="6" stroke-linecap="round"/>');

/** What stands before the sky of each level; `wide`: the window is wider than the scene. */
const LAND = {
  // Beijing: the Great Wall and the roofs of the old lanes.
  1: (wide) => `${layer('M-900 640L-420 470L-200 560L-60 500C0 470 40 452 74 462C112 474 128 520 168 520C210 520 226 430 276 418C330 406 356 480 440 468L700 540L1320 460', 1)}${layer('M-900 700L-300 590L-80 640C-20 612 20 586 62 590C112 594 132 640 182 634C232 628 250 566 304 562C352 558 380 600 440 588L820 640L1320 580', 2)}
    <g fill="none" stroke-linejoin="round"><path d="M-300 640L-80 634C-20 606 20 580 62 584C112 588 132 634 182 628C232 622 250 560 304 556C352 552 380 594 440 582L760 636" stroke="var(--p-wall)" stroke-width="15"/><path d="M-300 631L-80 625C-20 597 20 571 62 575C112 579 132 625 182 619C232 613 250 551 304 547C352 543 380 585 440 573L760 627" stroke="var(--p-wall2)" stroke-width="7" stroke-dasharray="7 6"/></g>
    ${tower(62, 562, 1.05)}${tower(182, 606, 0.8)}${tower(304, 533, 1.15)}${tower(-90, 612, 0.8)}${tower(470, 566, 0.8)}
    ${layer('M-900 720C-400 690 -100 716 40 690C150 670 220 716 320 700C420 684 700 720 1320 690', 3)}
    ${wide ? roof(-690, 748, 200, true) + roof(-480, 738, 210, true) + roof(720, 742, 220) + roof(960, 736, 230, true) : ''}${roof(-250, 742, 210)}${roof(470, 736, 230, true)}${roof(-34, 752, 176)}${roof(262, 744, 196, true)}${roof(120, 780, 170, true)}
    <path d="M-60 716Q100 752 210 722T480 712" stroke="var(--p-cord)" stroke-width="2" fill="none"/>${lantern(66, 752, 0.72, 0)}${lantern(206, 742, 0.8, -1.2)}${lantern(346, 734, 0.72, -0.6)}
    ${tree(30, 774)}${tree(400, 764, 0.8, -1)}${wide ? tree(-330, 780, 1.05) + tree(-560, 776, 0.8, -1) + tree(690, 780, 1, -1) + tree(930, 776, 0.85) : ''}`,
  // A big city by a river: towers, a bridge, a boat.
  2: (wide) => `${layer('M-900 640Q-500 590 -100 620T460 600T1320 620', 1)}
    ${[[-60, 560, 58], [4, 500, 50], [120, 540, 46], [214, 470, 56], [352, 520, 48], [404, 580, 60], ...(wide ? [[-760, 560, 70], [-660, 500, 60], [-540, 570, 66], [-420, 520, 58], [-300, 580, 70], [-180, 530, 60], [500, 540, 66], [600, 480, 58], [720, 560, 70], [850, 510, 60], [980, 570, 76]] : [])].map(([x, y, w]) => block(x, y, w, 760 - y, 1)).join('')}
    ${g(84, 760, 1, '<path d="M-22 0L-6 -180H6L22 0Z" fill="var(--p-wall)"/><path d="M-3 -180V-300H3V-180Z" fill="var(--p-wall)"/><circle cy="-92" r="30" fill="var(--p-wall2)"/><circle cy="-196" r="19" fill="var(--p-wall2)"/><circle cy="-252" r="9" fill="var(--p-wall2)"/><path class="lit" d="M-26 -92H26V-84H-26ZM-16 -196H16V-190H-16Z"/><path d="M0 -300V-336" stroke="var(--p-wall)" stroke-width="3"/>')}
    ${g(300, 760, 1, '<path d="M-24 0V-240Q-20 -276 0 -300Q20 -276 24 -240V0Z" fill="var(--p-wall)"/><path class="lit" d="M-9 -262Q0 -284 9 -262V-250H-9Z"/><path d="M-24 -200H24M-24 -160H24M-24 -120H24M-24 -80H24M-24 -40H24" stroke="var(--p-wall2)" stroke-width="5"/>')}
    ${[[-20, 650, 62], [160, 640, 60], [230, 690, 52], [376, 660, 66], ...(wide ? [[-700, 650, 80], [-590, 680, 70], [-340, 660, 84], [-230, 690, 66], [460, 680, 76], [560, 640, 70], [660, 690, 80], [790, 650, 76], [1050, 670, 84]] : [])].map(([x, y, w]) => block(x, y, w, 770 - y, 2)).join('')}
    ${[[-6, 764, 0.62], [62, 764, 0.46], [344, 764, 0.52], [410, 764, 0.68], ...(wide ? [[-160, 764, 0.6], [-330, 764, 0.7], [-520, 764, 0.55], [520, 764, 0.6], [680, 764, 0.7], [900, 764, 0.6]] : [])].map(([x, y, s], i) => tree(x, y, s, i % 2 ? -1 : 1)).join('')}
    ${river(762, g(150, 806, 1, '<g class="bob"><path d="M-60 0H64L48 24H-46Z" fill="#c8102e"/><path d="M-38 0V-18H30V0Z" fill="var(--p-house)"/><path class="lit" d="M-30 -13H-20V-5H-30ZM-12 -13H-2V-5H-12ZM6 -13H16V-5H6Z"/><path d="M-46 -18H40" stroke="var(--p-roof)" stroke-width="6" stroke-linecap="round"/></g>'))}`,
  // The river Li: steep green hills, a raft with a lamp.
  3: (wide) => `${layer('M-900 660Q-500 620 -120 664T260 650T700 668T1320 640', 1)}${wide ? karst(-700, 700, 130, 230, 1) + karst(-420, 700, 150, 180, 1) + karst(640, 700, 140, 220, 1) + karst(960, 700, 160, 180, 1) : ''}${karst(-40, 700, 110, 210, 1)}${karst(120, 700, 84, 270, 1)}${karst(290, 700, 100, 220, 1)}${karst(430, 700, 90, 290, 1)}
    ${wide ? karst(-560, 748, 140, 200, 2) + karst(-240, 748, 150, 230, 2) + karst(800, 748, 150, 220, 2) + karst(1120, 748, 140, 170, 2) + karst(560, 748, 90, 150, 2) : ''}${karst(30, 748, 96, 190, 2)}${karst(214, 748, 90, 150, 2)}${karst(372, 748, 100, 210, 2)}
    ${[[86, 744, 0.34], [150, 744, 0.44], [268, 744, 0.38], [330, 744, 0.5], [404, 744, 0.36], ...(wide ? [[-120, 744, 0.5], [-300, 744, 0.42], [560, 744, 0.5], [760, 744, 0.44]] : [])].map(([x, y, s], i) => tree(x, y, s, i % 2 ? -1 : 1)).join('')}
    ${river(740, `${layer('M-900 850Q-500 800 -200 846T60 838T140 870T420 846T760 850T1320 820', 3)}${tree(34, 846, 0.96)}${g(402, 850, 1, many(6, (i) => `<path d="M${-26 + i * 11} 20Q${-30 + i * 11} -30 ${-20 + i * 13} -70" stroke="var(--p-tree)" stroke-width="5" fill="none"/><path d="M${-20 + i * 13} -70q-14 4 -18 16M${-20 + i * 13} -70q12 6 14 18M${-24 + i * 12} -40q-13 3 -16 14" stroke="var(--p-tree)" stroke-width="5" fill="none" stroke-linecap="round"/>`))}${g(196, 792, 1, '<g class="bob"><path d="M-58 0Q0 12 58 -2" stroke="var(--p-wall2)" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M-6 0V-30Q0 -38 6 -30V0Z" fill="#c8102e"/><circle cy="-40" r="8" fill="#dfa478"/><path d="M-20 -42Q0 -62 20 -42Z" fill="#e7a93a"/><path d="M10 -26L34 14" stroke="var(--p-cord)" stroke-width="3"/><circle class="glow" cx="-44" cy="-20" r="22"/><path d="M-44 0V-30" stroke="var(--p-cord)" stroke-width="3"/><circle cx="-44" cy="-18" r="7" fill="#e7a93a"/></g>')}`)}`,
  // Xi'an: the city wall with its gate tower, a tall pagoda, kites.
  4: (wide) => `${layer('M-900 620Q-560 540 -240 600T220 560T700 600T1320 560', 1)}${layer('M-900 690Q-420 640 -60 680T460 660T1320 680', 2)}
    ${g(72, 330, 1, '<g class="swing"><path d="M0 -22L18 0L0 26L-18 0Z" fill="#c8102e"/><path d="M0 -22V26M-18 0H18" stroke="#e7a93a" stroke-width="2"/><path d="M0 26Q-14 44 2 58T-4 88" stroke="#e7a93a" stroke-width="3" fill="none"/></g><path d="M0 0Q120 140 160 400" stroke="var(--p-cord)" stroke-width="1.5" fill="none" opacity=".6"/>')}
    ${pagoda(330, 724, 1.12, 7)}${wide ? pagoda(-420, 724, 0.8, 5) + pagoda(820, 724, 0.8, 5) : ''}
    ${layer('M-900 740H1320', 3)}${tree(16, 744, 0.9)}${tree(232, 744, 0.62, -1)}${tree(412, 748, 0.86, -1)}${wide ? tree(-160, 744, 0.8, -1) + tree(-330, 744, 0.95) + tree(560, 744, 0.9) + tree(700, 744, 0.7, -1) : ''}
    <path d="M-900 716V${900}H1320V716Z" fill="var(--p-wall)"/><path d="M-900 712H1320" stroke="var(--p-wall2)" stroke-width="18" stroke-dasharray="15 10"/><path d="M-900 742H1320M-900 772H1320" stroke="var(--p-wall2)" stroke-width="2" opacity=".6"/>
    ${g(118, 716, 1, '<path d="M-86 0V-44H86V0Z" fill="var(--p-house)"/><path class="lit" d="M-70 -8V-34H-52V-8ZM-40 -8V-34H-22V-8ZM22 -8V-34H40V-8ZM52 -8V-34H70V-8Z"/><path d="M-108 -42Q-84 -48 -74 -70H74Q84 -48 108 -42Z" fill="var(--p-roof)"/><path d="M-62 -70V-96H62V-70Z" fill="var(--p-house)"/><path class="lit" d="M-48 -74V-90H-30V-74ZM-9 -74V-90H9V-74ZM30 -74V-90H48V-74Z"/><path d="M-86 -94Q-62 -100 -50 -126H50Q62 -100 86 -94Z" fill="var(--p-roof)"/><path d="M-54 -126H54M-108 -42H108M-86 -94H86" stroke="var(--p-ridge)" stroke-width="6" stroke-linecap="round"/><path d="M-32 90V34A32 32 0 0 1 32 34V90Z" fill="var(--p-ridge)"/>')}
    ${lantern(56, 700, 0.62, 0)}${lantern(180, 700, 0.62, -1.1)}`,
  // The hills of Yunnan: terraces under water, farmhouses, coffee and tea.
  5: (wide) => `${layer('M-900 560L-560 440L-300 540L-60 430L90 500L240 400L420 500L640 420L960 540L1320 440', 1)}${layer('M-900 640Q-500 560 -160 620T260 580T700 620T1320 580', 2)}
    ${many(wide ? 12 : 5, (i) => { const x = (wide ? -820 : -60) + i * (wide ? 180 : 120); return `<path d="M${x} ${640 + (i % 2) * 14}q46 -20 96 -4t92 -6" stroke="var(--p-water)" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M${x + 20} ${670 + (i % 2) * 12}q46 -18 90 -4t80 -6" stroke="var(--p-water)" stroke-width="10" fill="none" stroke-linecap="round"/>`; })}
    ${layer('M-900 740Q-460 670 -120 720T200 700T560 730T1320 700', 3)}
    ${many(wide ? 18 : 8, (i) => { const x = (wide ? -860 : -20) + i * (wide ? 124 : 64); return `<path d="M${x} ${758 + (i % 3) * 9}a13 11 0 0 1 26 0Z" fill="var(--p-tree)"/><circle cx="${x + 8}" cy="${752 + (i % 3) * 9}" r="2.4" fill="#e0483e"/><circle cx="${x + 17}" cy="${754 + (i % 3) * 9}" r="2.4" fill="#e0483e"/>`; })}
    ${farm(74, 716, 1)}${farm(150, 730, 0.8)}${farm(342, 716, 1.05)}${wide ? farm(-320, 716, 1) + farm(-560, 712, 0.9) + farm(640, 728, 1) + farm(900, 716, 0.9) : ''}${tree(14, 744, 0.84)}${tree(226, 736, 0.62, -1)}${tree(404, 746, 0.78, -1)}${wide ? tree(-440, 736, 0.9) + tree(-180, 740, 0.7, -1) + tree(560, 740, 0.9) + tree(790, 738, 0.7, -1) : ''}
    <path d="M100 676L330 672" stroke="var(--p-cord)" stroke-width="2" fill="none"/>${lantern(170, 692, 0.5, 0)}${lantern(250, 691, 0.5, -1)}`,
  // Pillars of rock above the clouds, a pavilion, cranes.
  6: (wide) => `${wide ? pillar(-700, 520, 60, 300, 1) + pillar(-520, 460, 46, 340, 1) + pillar(-300, 540, 64, 260, 1) + pillar(620, 480, 56, 320, 1) + pillar(860, 540, 66, 260, 1) + pillar(1080, 500, 50, 300, 1) : ''}${pillar(20, 470, 44, 330, 1)}${pillar(170, 520, 40, 280, 1)}${pillar(388, 430, 52, 370, 1)}
    ${g(0, 0, 1, `<path class="drift" d="M-900 690Q-700 640 -520 676T-160 668T60 664T260 676T460 660T800 676T1320 660V900H-900Z" fill="var(--p-mist)"/>`)}
    ${tree(28, 474, 0.4)}${tree(398, 432, 0.46, -1)}
    ${pillar(286, 566, 50, 240, 2)}${pillar(84, 600, 56, 220, 2)}${wide ? pillar(-420, 600, 60, 220, 2) + pillar(720, 590, 60, 220, 2) : ''}
    ${g(290, 566, 0.9, '<path d="M-26 0V-30H-20V0ZM20 0V-30H26V0Z" fill="#c8102e"/><path d="M-30 0H30" stroke="var(--p-ridge)" stroke-width="6" stroke-linecap="round"/><path class="lit" d="M-16 -4V-28H16V-4Z"/><path d="M-46 -28Q-20 -36 0 -62Q20 -36 46 -28Z" fill="var(--p-roof)"/><circle cy="-64" r="5" fill="#e7a93a"/>')}
    ${[[120, 380, 1], [186, 350, 0.7], [250, 410, 0.6]].map(([x, y, s]) => g(x, y, s, '<path class="bob" d="M-26 -6Q-12 -14 0 0Q12 -14 26 -6Q12 -6 2 6Q-10 -6 -26 -6Z" fill="var(--p-house)"/>')).join('')}
    <path class="drift" style="animation-delay:-9s" d="M-900 790Q-640 740 -420 776T-60 762T180 772T420 756T760 776T1320 760V900H-900Z" fill="var(--p-mist)"/>
    ${layer('M-900 840Q-460 780 -120 826T180 818T560 830T1320 800', 3)}${tree(40, 838, 1)}${pine(388, 838, 1.2)}`,
};

export const SEASONS = ['semi', 'panas', 'gugur', 'dingin'];
/** What comes down in a season (summer: fireflies in the dark theme); every one on its own way and at its own pace. */
const FALLS = [
  [9, '<svg viewBox="-8 -8 16 16"><path d="M0 -5C5 -5 6 2 0 6C-6 2 -5 -5 0 -5Z"/></svg>'], [7, ''],
  [9, '<svg viewBox="-9 -9 18 18"><path d="M0 7C-1 2 -9 1 -8 -5C-5 -7 -2 -7 0 -5C2 -7 5 -7 8 -5C9 1 1 2 0 7Z"/></svg>'], [16, ''],
];
const fall = (season) => `<div class="fall">${many(FALLS[season][0], (i) => { const a = (i * 0.618 + 0.13) % 1; const b = (i * 0.377 + 0.4) % 1; return `<i style="left:${Math.round(a * 100)}%;--o:${Math.round(b * 60)}%;--s:${(0.7 + b * 0.7).toFixed(2)};animation-duration:${(12 + b * 9).toFixed(1)}s;animation-delay:-${(a * 21).toFixed(1)}s">${FALLS[season][1]}</i>`; })}</div>`;

/** The scenery of level `lv` in one season (0–3); it stands still while the way scrolls over it. */
export function scenery(lv, wide = false, season = 0) {
  return `<div class="season ${SEASONS[season]}" data-season="${season}"><svg class="scenery" viewBox="0 0 420 900" preserveAspectRatio="xMidYMax ${wide ? 'meet' : 'slice'}" aria-hidden="true">
  <defs><linearGradient id="p-sky${season}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--p-l1)"/><stop offset=".55" stop-color="var(--p-l2)"/><stop offset="1" stop-color="var(--p-l3)"/></linearGradient></defs>
  <rect x="-2000" y="-900" width="4420" height="1800" fill="url(#p-sky${season})"/>
  <g class="stars" fill="#ffe9c9">${[[60, 120, 1.6], [128, 210, 1.2], [210, 96, 1.5], [176, 300, 1.2], [36, 330, 1.5], [392, 70, 1.3], [268, 250, 1.3], [384, 330, 1.6], [96, 60, 1.2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
  <circle class="halo" cx="318" cy="150" r="92"/><circle cx="318" cy="150" r="50" fill="var(--p-sun)"/>
  <g transform="translate(0 -74)">${cloud(24, 170, 1, 0)}${cloud(250, 268, 0.8, -6)}${cloud(120, 372, 0.62, -3)}${LAND[lv](wide)}
  <rect x="-900" y="846" width="2220" height="200" fill="var(--p-g3)"/></g></svg>${fall(season)}</div>`;
}

/* ---------- the way ---------- */

const STEP = 176; const TOP = 150; // from one chapter to the next, and above the first one
/** How high chapter `i` (0 …) stands on the map. */
export const heightOf = (i) => TOP + i * STEP;
/**
 * The season at height `y` of a map of `n` chapters: [season 0–3, how much of the next one lies over it, 0–1]. Each has a
 * quarter of the chapters, and the next one comes over it within two of them.
 */
export function seasonAt(y, n) {
  const at = ((y - TOP) / STEP + 0.5) * (4 / n); const edge = Math.min(3, Math.max(1, Math.round(at)));
  return [edge - 1, Math.min(1, Math.max(0, (at - edge) / Math.min(0.9, 8 / n) + 0.5))];
}
const X = [0.34, 0.6, 0.73, 0.5, 0.27, 0.42, 0.69, 0.72, 0.46, 0.26, 0.38, 0.64, 0.74, 0.52, 0.3];
/** Where `n` chapters stand on a map `width` wide: { points: [[x, y], …], height }. */
export const wayOf = (n, width) => ({ points: Array.from({ length: n }, (_, i) => [Math.round(X[i % X.length] * width), TOP + i * STEP]), height: TOP + STEP * (n - 1) + 300 });
/** The line through the first `n` points. */
export const lineOf = (points, n = points.length) => (n > 0 ? `M${points[0].join(' ')}${points.slice(1, n).map(([x, y], i) => { const [a, b] = points[i]; return `C${a} ${(b + STEP * 0.55).toFixed(1)} ${x} ${(y - STEP * 0.55).toFixed(1)} ${x} ${y}`; }).join('')}` : '');

const R = 46; const ROUND = 2 * Math.PI * R;
/** How far the ring is drawn for `part` (0–1) of a chapter. */
export const ringOf = (part) => `${(ROUND * part).toFixed(1)} ${ROUND.toFixed(1)}`;
/** The disc of a chapter: its picture on one of five colours, in a ring that closes as its lessons are finished. */
export const disc = (ch, part) => (pixelOn() ? `<span class="disc w${((ch.n - 1) % 5) + 1}">${picture(ch.i)}<i class="pbar"><b style="width:${Math.round(part * 100)}%"></b></i></span>` : `<span class="disc w${((ch.n - 1) % 5) + 1}">${picture(ch.i)}<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${R}"/><circle class="fill" cx="50" cy="50" r="${R}" stroke-dasharray="${ringOf(part)}" transform="rotate(-90 50 50)"/></svg></span>`);
