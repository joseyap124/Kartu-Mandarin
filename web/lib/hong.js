// Hong Hong 红红, the red panda that keeps the learner company (its movement is in style.css, under
// "Hong Hong"). The figure stands on y = 182 of a 200 × 200 box. Its parts are classes: .hop (the whole
// figure), .sq (squash and stretch), .tail, .ear, .arm, .face, and every pair of eyes and mouth it has;
// the mood, data-s on the <svg>, says which of them show and how they move.

import { dots } from './pixel.js';

export const MOODS = ['diam', 'sapa', 'pikir', 'bicara', 'senang', 'salah', 'selesai', 'tidur'];

const INK = '#2a1108';
const LINE = `fill="none" stroke="${INK}" stroke-linecap="round"`;
const eye = (x) => `<g class="eye"><ellipse cx="${x}" cy="97" rx="8.5" ry="10" fill="${INK}"/><circle cx="${x - 2.5}" cy="93.4" r="3.1" fill="#fff"/><circle cx="${x + 3}" cy="100.8" r="1.5" fill="#fff" opacity=".85"/></g>`;
const arc = (x, up) => `<path d="M${x - 8.5} ${up ? 100 : 96}Q${x} ${up ? 87.5 : 105} ${x + 8.5} ${up ? 100 : 96}"/>`;
const EYES = `<g class="e-open">${eye(77)}${eye(123)}</g>
  <g class="e-joy" ${LINE} stroke-width="4">${arc(77, true)}${arc(123, true)}</g>
  <g class="e-shut" ${LINE} stroke-width="4">${arc(77, false)}${arc(123, false)}</g>
  <g class="e-brow" ${LINE} stroke-width="3.2"><path d="M70 85L84 79"/><path d="M116 79L130 85"/></g>`;
const MOUTHS = `<path class="m-smile" d="M91 120Q95.5 126 100 120Q104.5 126 109 120" ${LINE} stroke-width="3.2" stroke-linejoin="round"/>
  <g class="m-open"><path d="M90 119Q100 116 110 119Q109 133 100 133Q91 133 90 119Z" fill="#5c0f1c"/><path d="M94 130Q100 124 106 130Q100 134 94 130Z" fill="#ff8b98"/></g>
  <path class="m-sad" d="M93 127Q100 120 107 127" ${LINE} stroke-width="3.2"/>
  <ellipse class="m-o" cx="100" cy="124" rx="5" ry="6" fill="#5c0f1c"/>`;
const HEAD = 'M42 96C40 62 68 46 100 46C132 46 160 62 158 96C156 126 130 138 100 138C70 138 44 126 42 96Z';
const TAIL = 'M122 168C166 176 188 146 176 112';

let count = 0; // several can be on one page, and the gradient and the mask of each need an id of their own
/**
 * The drawing in mood `mood`. It says nothing to a screen reader: what matters is always written beside it. For a scene
 * (lib/scene.js) it holds something: `back` is drawn behind its body, `front` before it, `arms` false leaves its arms out.
 */
export function hong(mood = 'diam', cls = '', { back = '', front = '', arms = true } = {}) {
  const id = `hh${++count}`;
  // data-k is a short sign of life (lib/stage.js): who greets waves as soon as it is on the screen.
  return dots(`<svg class="hong${cls ? ` ${cls}` : ''}" data-s="${MOODS.includes(mood) ? mood : 'diam'}"${mood === 'sapa' ? ' data-k="hai"' : ''} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
  <defs><linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8793a"/><stop offset="1" stop-color="#cc5a22"/></linearGradient><clipPath id="${id}c"><path d="${HEAD}"/></clipPath></defs>
  <ellipse class="shade" cx="100" cy="183" rx="50" ry="6"/>
  <g class="hop"><g class="sq"><g class="body">${back}
  <g class="tail" fill="none" stroke-width="26"><path d="${TAIL}" stroke="#d4622a" stroke-linecap="round"/><path d="${TAIL}" stroke="#f6b981" stroke-dasharray="10 13" stroke-dashoffset="-26"/><path d="M179 122Q179 117 176 112" stroke="#4a2212" stroke-linecap="round"/></g>
  <g fill="#4a2212"><ellipse cx="78" cy="176" rx="15" ry="8"/><ellipse cx="122" cy="176" rx="15" ry="8"/></g>
  <path d="M62 158C62 134 78 124 100 124C122 124 138 134 138 158C138 174 124 180 100 180C76 180 62 174 62 158Z" fill="#5e2c18"/>
  <g class="ear l"><path d="M44 76C34 52 42 34 56 36C70 38 78 50 80 60Z" fill="#fff3e4" stroke="#e6b88f" stroke-width="1.6"/><path d="M52 70C46 54 50 46 57 47C65 48 70 55 72 61Z" fill="#7a3417"/></g>
  <g class="ear r"><path d="M156 76C166 52 158 34 144 36C130 38 122 50 120 60Z" fill="#fff3e4" stroke="#e6b88f" stroke-width="1.6"/><path d="M148 70C154 54 150 46 143 47C135 48 130 55 128 61Z" fill="#7a3417"/></g>
  <path d="${HEAD}" fill="url(#${id}h)"/>
  <g clip-path="url(#${id}c)"><path d="M36 92C52 86 70 96 72 112C74 126 66 138 54 140H30Z" fill="#fff3e4"/><path d="M164 92C148 86 130 96 128 112C126 126 134 138 146 140H170Z" fill="#fff3e4"/><path d="M72 104Q76 124 66 142H82L90 112Z" fill="#a8481a"/><path d="M128 104Q124 124 134 142H118L110 112Z" fill="#a8481a"/></g>
  <path d="${HEAD}" fill="none" stroke="#c9682f" stroke-opacity=".5" stroke-width="1.6"/>
  <ellipse cx="100" cy="118" rx="22" ry="17" fill="#fff3e4"/>
  <g fill="#fff3e4"><ellipse cx="78" cy="77" rx="10" ry="6" transform="rotate(-22 78 77)"/><ellipse cx="122" cy="77" rx="10" ry="6" transform="rotate(22 122 77)"/></g>
  <path d="M62 136Q100 158 138 136L141 147Q100 171 59 147Z" fill="#c8102e"/><path d="M118 152L134 148L138 172L124 175Z" fill="#a90d27"/><path d="M124 175L138 172L138.6 176L124.6 179Z" fill="#f7c04a"/>
  <g class="face">${EYES}<path d="M93 108Q100 104 107 108Q106 115 100 116Q94 115 93 108Z" fill="${INK}"/>${MOUTHS}</g>
  ${arms ? '<g fill="none" stroke="#4a2212" stroke-width="15" stroke-linecap="round"><path class="arm l" d="M70 146Q60 152 58 164"/><path class="arm r" d="M130 146Q140 152 142 164"/></g>' : ''}
  </g>${front}</g></g>
  <g class="zz" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M150 40h11l-11 13h11"/><path d="M167 16h14l-14 16h14"/></g></svg>`, 'hong', back || front ? `${cls} ${(back + front).replace(/[^\u3400-\u9fff]/g, '')}` : '');
}

/** Puts a figure in a mood and plays it from the start, also when it was in that mood already. */
export function setMood(svg, mood) {
  if (!svg) return;
  svg.removeAttribute('data-k');
  svg.dataset.s = '';
  svg.getBoundingClientRect(); // the movement of a mood starts anew only when it was gone for a moment
  svg.dataset.s = mood;
}

/**
 * What Hong Hong says on Beranda: a greeting for the time of day; once some answers of today's goal are in,
 * a cheer; and praise when the goal is reached. { zh, py, id }
 */
export function greeting(hour, { goal = 0, done = 0 } = {}) {
  if (goal && done >= goal) return { zh: '太棒了！', py: 'tài bàng le', id: 'Hebat sekali!' };
  if (goal && done) return { zh: '加油！', py: 'jiāyóu', id: 'Semangat!' };
  if (hour >= 4 && hour < 11) return { zh: '早上好！', py: 'zǎoshang hǎo', id: 'Selamat pagi!' };
  if (hour >= 11 && hour < 13) return { zh: '中午好！', py: 'zhōngwǔ hǎo', id: 'Selamat siang!' };
  if (hour >= 13 && hour < 18) return { zh: '下午好！', py: 'xiàwǔ hǎo', id: hour < 15 ? 'Selamat siang!' : 'Selamat sore!' };
  return { zh: '晚上好！', py: 'wǎnshang hǎo', id: 'Selamat malam!' };
}

/** What Hong Hong says to `run` right answers one after the other: at three, five, ten, and at every five after that. { zh, py } */
export function praise(run) {
  if (run === 3) return { zh: '很好！', py: 'hěn hǎo' };
  if (run === 5) return { zh: '真棒！', py: 'zhēn bàng' };
  if (run < 10 || run % 5) return null;
  return run % 10 ? { zh: '太棒了！', py: 'tài bàng le' } : { zh: '太厉害了！', py: 'tài lìhai le' };
}

/** Its face turns to the point (x, y) of the screen for a moment. */
export function glance(svg, x, y) {
  const { left, top, width, height } = svg.getBoundingClientRect();
  if (!width || top > innerHeight) return;
  const dx = x - left - width / 2; const dy = y - top - height / 2; const far = Math.hypot(dx, dy) || 1;
  const face = svg.querySelector('.face');
  if (!face) return; // in dots (lib/pixel.js) its eyes stay where they are
  face.style.transform = `translate(${((dx / far) * 6).toFixed(1)}px, ${((dy / far) * 6).toFixed(1)}px)`;
  setTimeout(() => { face.style.transform = ''; }, 700);
}

/** The mood that goes with a result in percent. */
export const moodOf = (pct) => (pct >= 80 ? 'selesai' : pct >= 50 ? 'senang' : pct >= 20 ? 'bicara' : 'salah');
