// Xiaoka (小卡): the app shell. Screens are routed on the URL hash so Android's back button
// and the browser's back button both step back one screen.
import { numToMark, tonePieces, pinyinMatches, hanCount, syllables } from './lib/pinyin.js';
import { schedule, nextInterval, reviewQueue, intervalLabel, isMastered, isNew, RATINGS } from './lib/srs.js';
import { meaningMatches, meaningWords, splitMeaning, alike, cardChoices, apart } from './lib/answer.js';
import { makeCard, makeDeck, parseImport, exportText, starterDecks } from './lib/decks.js';
import { makeBackup, readBackup, restored, clean } from './lib/backup.js';
import { validateDeckFile, deckFromFile, mergeDeck, plan } from './lib/sync.js';
import { toneTargets, gradeTones, listenChoices, writableChars } from './lib/drill.js';
import { segment } from './lib/segment.js';
import { EXTRA } from './lib/extra-words.js';
import { searchWords, searchNear, searchBase, entryOf, isJust, rarity, finder, plainPy, parseLead, prepareSearch, isPrepared, wordsWithChar, wordsContaining, sentencesWith, levelOf } from './lib/search.js';
import { english } from './lib/english.js';
import { readCedict } from './lib/cedict.js';
import { stamp, accept, adopt, bury, mergeState, toSyncFile, allLogs } from './lib/merge.js';
import { sentencesOf, tilesFor, orderOk, answersOf, spokenMatch, heardHan, heardWords, isWord, dictationScore, pinyinSentenceOk } from './lib/sentence.js';
import { buildExam, grade, levelWords, EXAM_SIZE, EXAM_SECONDS, PASS } from './lib/exam.js';
import { pairItems, pairChoices, pairLabel, sandhiItems, sandhiRound, shuffled } from './lib/nada.js';
import { CL_INFO, measureItems, measureQuestion, yiWith } from './lib/measure.js';
import { tradOf, toSimplified } from './lib/trad.js';
import { cleanShared, shareKind } from './lib/share.js';
import { audioPlan, sentencePlan, sylKeys, sameReading } from './lib/audio.js';
import { actorVoice, mandarinVoices, pickVoice } from './lib/voice.js';
import { hearTones, spokenTones, signalToNoise, MIN_SNR } from './lib/tone.js';
import { storySentences, meaningChoices } from './lib/listen.js';
import { buildQuiz, gapWords, isOrder, isShort, optionsFor, QUIZ_SIZE } from './lib/grammar.js';
import { buildMock, gradeMock, isRight, FORMAT as MOCK_FORMAT, SECTIONS, PASS_PCT as MOCK_PASS } from './lib/mock.js';
import { markAnswer, hardCards, HARD_CLEAR } from './lib/hard.js';
import { countVisit, GOATCOUNTER } from './lib/stats.js';
import { addDays, dayOf as localDay, daysFrom, mondayOf, streakOn } from './lib/days.js';
import { buildLevelMix, afterLevel, levelStep, shortMeaning, PER_LEVEL, EXTRA_LEVEL } from './lib/placement.js';
import { CHAPTERS, PASS as LESSON_PASS, byEar, carryOver, currentChapter, examplesOf, familiar, flowOf, goalsOf, hearable, hearing, inParts, linesOf, meantBy, nextPart, nextStep, noteStep, noted, partsOf, passedIn, starsIn, patternsOf, piecesOf, roleOf, rolePlan, sentencePlan as sentenceStep, stagesLeft, stagesOf, starsFor, starsOf, stepAt, stepsDone, storyOrder, storyPart, testPlan, textCards, wordChoices, wordPlan } from './lib/lesson.js';
import { disc, lineOf, ringOf, scenery, SEASONS, seasonAt, wayOf } from './lib/path-map.js';
import { pixelOn, watchDots } from './lib/pixel.js';
import { pull } from './lib/pull.js';
import { pixelIcon } from './lib/pixel-icons.js';
import { houseHigh, layLand, pixelWay } from './lib/pixel-map.js';
import { corner, goRound, picture, pictureOf, place as room, usePictures } from './lib/places.js';
import { person } from './lib/people.js';
import { screens, vista } from './lib/play.js';
import { writing } from './lib/writing.js';
import { parseTemplates, recognize, strokeCheck } from './lib/hwr.js';
import { RELEASES, newer, fromRelease, checkDue, isRelease } from './lib/update.js';
import { greeting, hong, moodOf, praise, setMood } from './lib/hong.js';
import { calm, countUp, glide, move, pop, shake, SPRING, turnTo, unfold } from './lib/motion.js';
import { figure, perform, release } from './lib/scene.js';
import { arrive, MENUS, MOVING, playIcon } from './lib/arrive.js';
import { opening, opens, shut } from './lib/opening.js';
import { watchSound } from './lib/follow.js';
import { exampleOf, onCard, openPack, paceOf, packsOf, recOf, spoken, toldOf } from './lib/spoken.js';
import { newMate, watchStage } from './lib/stage.js';

const KEY = 'kartu-mandarin.v1';
// Set files are read from GitHub first, so a pushed set reaches the app without a new APK.
const REMOTE = 'https://raw.githubusercontent.com/joseyap124/Kartu-Mandarin/main/web/decks/';
const NATIVE = Boolean(window.Capacitor?.isNativePlatform?.());
window.__androidBack = () => androidBack(); // for tests: what the Android back button would do
const Plugins = window.Capacitor?.Plugins ?? {};
// Which build this is: scripts/build.js writes { series, commit, date } here. null when served straight from web/.
const BUILD = null;
const app = document.getElementById('app');

/* ---------- state ---------- */

const DEFAULT_SET = { strict: true, front: 'h', showPy: true, newLimit: 15, theme: 'auto', rate: 0.8, autoSay: false, listenMode: 'mc', writeOutline: false, toneColor: true, goal: 20, script: 'simp', stats: true, maskot: true, look: 'biasa' };
let S = load();
// Google access token { token, exp }. In the browser it is also kept in localStorage until it
// expires (about an hour), so reopening the site within that hour syncs without a tap. It can
// only reach this app's own folder in Drive (drive.appdata).
const TOKEN_KEY = 'kartu-mandarin.gtoken';
let gToken = (() => { try { const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); return t && t.exp > Date.now() + 60_000 ? t : null; } catch (e) { return null; } })();
function keepToken(t) {
  gToken = t;
  try { if (t) localStorage.setItem(TOKEN_KEY, JSON.stringify(t)); else localStorage.removeItem(TOKEN_KEY); } catch (e) { /* memory only */ }
}
let syncBusy = false;
let syncTimer = null;
let nativeReady = null;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.decks)) return { removed: [], library: [], tomb: {}, sync: { on: false }, ...raw, set: { ...DEFAULT_SET, ...raw.set }, streak: raw.streak || { last: '', n: 0, best: 0 } };
  } catch (e) { /* fall through to a first run */ }
  return { decks: starterDecks(), set: { ...DEFAULT_SET }, streak: { last: '', n: 0, best: 0 }, removed: [], library: [], tomb: {}, sync: { on: false }, welcome: true };
}
if (!S.dev) S.dev = Math.random().toString(36).slice(2, 10); // this device, for the per-device answer log
// Built-in sets made before sync existed get their `seed`, so two devices see them as one set.
for (const d of S.decks) if (!d.src && !d.seed && ['HSK 1: kata dasar', 'Angka dasar'].includes(d.title)) d.seed = d.title;
// Every save marks changed decks and cards with the time (mt), so a sync knows which copy is newer.
let SIGS = stamp(S.decks);
function saveQuiet() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch (e) { toast('Penyimpanan penuh atau tidak tersedia. Simpan cadangan melalui menu Pengaturan.'); return false; }
}
function save() {
  SIGS = stamp(S.decks, SIGS);
  saveQuiet();
  syncSoon();
}
saveQuiet();

// "Kata sering salah" is a set made on the spot from the hard cards of every set (the same card objects,
// so progress made there counts in their own sets too).
const HARD_ID = 'sulit';
const hardDeck = () => ({ id: HARD_ID, title: 'Kata sering salah', desc: '', virtual: true, cards: hardCards(S.decks.flatMap((d) => d.cards)) });
// So are the words of a chapter of Belajar per bab, which come from several sets: "bab-hsk3-05" (its lessons are loaded).
const BAB_SET = /^bab-(hsk\d-\d\d)$/;
function babDeck(id) {
  const ch = LESSONS[levelIn(id)]?.find((c) => c.id === id);
  return ch && { id: `bab-${id}`, title: `HSK ${ch.lv} · Bab ${ch.n}: ${ch.t}`, desc: '', virtual: true, bab: id, cards: lessonCards(ch) };
}
const deckById = (id) => (id === HARD_ID ? hardDeck() : BAB_SET.test(id) ? babDeck(id.slice(4)) : S.decks.find((d) => d.id === id));
/** The page of a set, which its study modes lead back to. */
const setPage = (d) => (d.bab ? `#bab/${d.bab}` : `#deck/${esc(d.id)}`);
const pool = (d) => (d.onlyStar && d.cards.some((c) => c.star) ? d.cards.filter((c) => c.star) : d.cards);
const allCards = () => S.decks.flatMap((d) => d.cards);

/** Called after any answer: keeps the daily streak and the per-day answer log for Statistik. */
function studied(right = 0, total = 0) {
  const today = localDay();
  if (total) {
    const log = S.log || (S.log = {});
    const row = log[today] || (log[today] = [0, 0]);
    const goal = S.set.goal || 0;
    const before = row[0];
    row[0] = Math.max(0, row[0] + total); row[1] = Math.max(0, row[1] + right);
    if (goal && before < goal && row[0] >= goal) setTimeout(() => toast(`Target harian tercapai: ${goal} jawaban!`), 700);
  }
  if (total < 0) return; // an answer taken back
  const st = S.streak;
  if (st.last >= today) return; // ">": synced from a device in a time zone where it is already tomorrow
  grown = true;
  st.n = st.last === addDays(today, -1) ? st.n + 1 : 1;
  st.best = Math.max(st.best || 0, st.n);
  st.last = today;
}
let grown = false; // today was added to the streak; the next result shows it (weekHtml)
const streakNow = () => streakOn(S.streak);

/* ---------- small helpers ---------- */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const $ = (s, el = app) => el.querySelector(s);
const $$ = (s, el = app) => [...el.querySelectorAll(s)];

function py(p) {
  return tonePieces(p, 'pinyin').map((x) => (x.tone ? `<span class="t${x.tone}">${esc(x.text)}</span>` : esc(x.text))).join('');
}
function hz(c) {
  return tonePieces(c.ced ? (tradOn() && c.t) || c.h : zh(c.h, c.p), 'hanzi', c.p).map((x) => (x.tone ? `<span class="t${x.tone}">${esc(x.text)}</span>` : esc(x.text))).join('');
}
/* Traditional hanzi (Pengaturan → Bentuk hanzi), loaded only when needed. Words are stored and
   looked up simplified; only what is shown is converted. */
const tradOn = () => S.set.script === 'trad';
const isHan = (ch) => /\p{Script=Han}/u.test(ch);
const tradChars = (t) => [...t].map((ch) => (isHan(ch) ? tradOf(TRAD, ch, '', false) || ch : ch)).join('');
/**
 * `text` as shown: traditional when chosen and known for certain, otherwise as stored. With the
 * pinyin `p` the word is converted by reading; without it, text is split into dictionary words and a
 * word is converted only when all its readings agree (发 in 头发 and 发现 differ: 髮, 發).
 */
function zh(text, p) {
  const t = String(text ?? '');
  if (!tradOn() || !/\p{Script=Han}/u.test(t)) return t;
  if (!TRAD) { loadTrad(); return t; }
  const k = t.trim();
  if (p) return tradOf(TRAD, k, p, !!DICT?.has(k)) ? t.replace(k, tradOf(TRAD, k, p, !!DICT?.has(k))) : t;
  if (!DICT) return tradChars(t);
  return segment(t, (w) => DICT.has(w), DICT.maxLen).map((x) => {
    if (!x.word) return tradChars(x.text);
    const forms = DICT.get(x.text).map(([rp]) => tradOf(TRAD, x.text, rp, true));
    return forms[0] && forms.every((f) => f === forms[0]) ? forms[0] : x.text;
  }).join('');
}
const applyScript = () => document.documentElement.classList.toggle('trad', tradOn());
// Hanzi of the dictionary's words stay as they are when text is made simplified (著 in 著名).
let dictChars = null;
const keepChar = (ch) => Boolean(DICT) && (dictChars ||= new Set([...DICT.keys()].join(''))).has(ch);
/** Text as the dictionary writes it: traditional hanzi made simplified once trad.json is loaded. */
const simplified = (t) => (TRAD ? toSimplified(TRAD, t, keepChar) : t);
let TRAD = null; let tradLoading = null;
function loadTrad() {
  // Once loaded, a page drawn without it is drawn again (not a study round, which would restart,
  // nor the editor, which would lose what is typed).
  tradLoading ||= fetch('trad.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => {
    TRAD = d;
    if (!d) tradLoading = null;
    else if (routeName !== null && tradOn() && !studyNow && !['settings', 'edit', 'new', 'search'].includes(location.hash.replace(/^#\/?/, '').split('/')[0])) redraw();
    return d;
  });
  return tradLoading;
}
/** The hanzi of a card in 田字格 practice squares, coloured by tone. */
function grid(c) {
  const pieces = tonePieces(zh(c.h, c.p), 'hanzi', c.p);
  const chars = pieces.length === 1 && [...pieces[0].text].length > 1 ? [...pieces[0].text].map((t) => ({ text: t, tone: 0 })) : pieces;
  const n = chars.length;
  if (n > 6 || hanCount(c.h) === 0) return `<div class="hz bigm">${hz(c)}</div>`;
  return `<div class="tzgs ${n >= 4 ? 'many' : n === 3 ? 'n3' : ''}">${chars.map((x) => `<div class="tzg"><span class="${x.tone ? `t${x.tone}` : ''}">${esc(x.text)}</span></div>`).join('')}</div>`;
}

// The parts .i1, .i2 … of an icon move when its menu arrives (lib/arrive.js).
const ICONS = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  puzzle: '<path class="i1" d="M4 8h5V6.8a2.3 2.3 0 1 1 4.6 0V8H18v4.4h1a2.3 2.3 0 1 1 0 4.6h-1V21H4z"/>',
  gear: '<path d="M9.5 4.8 9.9 2.2h4.2l.4 2.6.8.4 2.1-1.6 3 3-1.6 2.1.4.8 2.6.4v4.2l-2.6.4-.4.8 1.6 2.1-3 3-2.1-1.6-.8.4-.4 2.6H9.9l-.4-2.6-.8-.4-2.1 1.6-3-3 1.6-2.1-.4-.8-2.6-.4V9.9l2.6-.4.4-.8-1.6-2.1 3-3 2.1 1.6z"/><circle cx="12" cy="12" r="3"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  cloud: '<path d="M7 19h10.5a4 4 0 0 0 .6-8A6 6 0 0 0 6.5 10.6 4.2 4.2 0 0 0 7 19z"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.9 2-2 0-1.4-1.2-2-1.2-3.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-3.9-4-7-9-7z"/><circle cx="7.5" cy="11.5" r="1.2"/><circle cx="10.5" cy="7.5" r="1.2"/><circle cx="15.5" cy="8" r="1.2"/>',
  save: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4 20h16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="wave" d="M16.5 8.5a5 5 0 0 1 0 7"/><path class="wave b" d="M19 6a8.5 8.5 0 0 1 0 12"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
  plus: '<path class="i1" d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  cards: '<rect class="i1" x="3" y="6" width="14" height="14" rx="2"/><path class="i2" d="M7 3h12a2 2 0 0 1 2 2v12"/>',
  learn: '<path class="i1" d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M7 10v5c3 2 7 2 10 0v-5"/>',
  test: '<rect x="5" y="3" width="14" height="18" rx="2"/><path class="i1" d="M9 8h6"/><path class="i2" d="M9 12h6"/><path class="i3" d="M9 16h3"/>',
  match: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  review: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/><path d="M12 8v4l3 2"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  check: '<path class="i1" pathLength="1" d="M5 12.5l4.5 4.5L19 7"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/><path d="M9 7h6"/>',
  ear: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect class="i1" x="3" y="14" width="4" height="7" rx="1.5"/><rect class="i2" x="17" y="14" width="4" height="7" rx="1.5"/>',
  tone: '<path class="i1" d="M3 7h4"/><path class="i2" d="M9 17l4-10"/><path class="i3" d="M15 7l3 10 3-6"/>',
  pen: '<path class="i1" d="M4 20l4-1L19 8l-3-3L5 16l-1 4zM14 7l3 3"/><path class="i2" d="M13 20h8"/>',
  google: '<path d="M21 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5.1a4.4 4.4 0 0 1-1.9 2.9v2.4h3c1.8-1.6 2.8-4.1 2.8-7z"/><path d="M12 21c2.5 0 4.6-.8 6.2-2.3l-3-2.4c-.8.6-1.9.9-3.2.9-2.5 0-4.6-1.7-5.3-3.9H3.6v2.4A9.4 9.4 0 0 0 12 21z"/><path d="M6.7 13.3a5.6 5.6 0 0 1 0-3.6V7.3H3.6a9.4 9.4 0 0 0 0 8.4z"/><path d="M12 6.4c1.4 0 2.6.5 3.6 1.4l2.7-2.7A9.4 9.4 0 0 0 3.6 7.3l3.1 2.4C7.4 7.9 9.5 6.4 12 6.4z"/>',
  read: '<path class="i1" d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2z"/><path class="i2" d="M22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  path: '<circle class="i1" cx="6" cy="19" r="2.5"/><circle class="i2" cx="18" cy="5" r="2.5"/><path class="i3" d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>',
  home: '<path class="i1" d="M3 11.5L12 4l9 7.5"/><path class="i2" d="M5.5 10v10h13V10"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  erase: '<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="M16 10l-4 4M12 10l4 4"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path class="i1" d="M6 10h.01"/><path class="i2" d="M10 10h.01"/><path class="i3" d="M14 10h.01"/><path class="i4" d="M18 10h.01"/><path class="i5" d="M7 14h10"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  flame: '<path d="M12 3c.6 3.2 4.9 5.3 4.9 10a4.9 4.9 0 0 1-9.8 0c0-1.9.9-3.2 2-4.2.1 1.6.8 2.5 1.7 2.9C10.5 8.6 10.7 5.6 12 3z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  bubble: '<path d="M4 5h16v11H9l-5 4z"/><path class="i1" d="M8 9.5h8"/><path class="i2" d="M8 12.5h5"/>',
  mic: '<rect class="i1" x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  swap: '<path class="i1" d="M7 4L3 8l4 4M3 8h14"/><path class="i2" d="M17 20l4-4-4-4M21 16H7"/>',
  shuffle: '<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c2 0 3.2-1.6 4.4-3.6M14 7.6C15 7.2 16.4 7 18 7h3"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/>',
};
const icon = (n, fill = false) => (pixelOn() ? pixelIcon(n, fill) : `<svg${MOVING.includes(n) ? ` data-icon="${n}"` : ''} viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`);

// Inside a study mode the way out is a close button (✕), as in Quizlet; route() sets this.
let studyNow = false;
const wideness = (s) => [...String(s)].reduce((n, c) => n + (c > '\u2e80' ? 2 : 1), 0); // a hanzi is as wide as two letters
/** The title of a screen, with a small line above it. Both may take two lines; a long title has smaller letters. */
const headHtml = (title, kicker = '') => `${kicker ? `<small>${esc(kicker)}</small>` : ''}<span${wideness(title) > 20 ? ' class="long"' : ''}>${esc(title)}</span>`;
// The top of a menu is a stage where Hong Hong does something (lib/scene.js), each in its own colour. White is read well on all of them (5.8:1 and more).
const PODIUM = { kartu: '#0f6a58', buat: '#4d4691', baca: '#1f5699', angkat: '#79305f' };
// In the pixel look (lib/pixel.js) it is a place instead.
const ROOMS = { kartu: 'kamar', buat: 'kelas', baca: 'perpustakaan', angkat: 'gor' };
const behind = (spec) => (pixelOn() ? room(spec) : '');
function top(title, { back = '#', actions = '', extra = '', kicker = '', act = '' } = {}) {
  const podium = act && mascotOn(); // without Hong Hong the header is like that of any other screen
  return `<header class="top${podium ? ' podium' : ''}"${podium ? ` data-act="${act}" style="--podium:${PODIUM[act]}"` : ''}>${podium ? behind(ROOMS[act]) : ''}<div class="bar">
    ${back ? (studyNow ? `<a class="icon" href="${back}" aria-label="Tutup">${icon('x')}</a>` : `<a class="icon" href="${back}" aria-label="Kembali">${icon('back')}</a>`) : ''}
    <h1>${headHtml(title, kicker)}</h1>${podium ? `<span class="actor" aria-hidden="true">${figure(act, zh)}</span>` : ''}${actions}</div>${extra}</header>`;
}
/** Tells `el` how high the header is (--head): what sticks right under it, or fills the rest of the screen. */
const underHead = (el) => el?.style.setProperty('--head', `${$('header.top').offsetHeight}px`);
/** The title of a set in two parts, so that a narrow screen shows both: "HSK 1 · Orang & Keluarga" → "HSK 1" and "Orang & Keluarga". */
const titleParts = (t) => { const m = /^(HSK \d · Bab \d+|Bacaan): (.+)$/.exec(t) || /^([^·:]{2,16}) · (.+)$/.exec(t); return m ? [m[1], m[2]] : ['', t]; };
/** The header of a set, or of a study mode for it ("Tes · HSK 1"). */
function setTop(d, mode = '', opts = {}) {
  const [part, name] = titleParts(d.title);
  return top(name, { kicker: [mode, part].filter(Boolean).join(' · '), ...(mode ? { back: setPage(d) } : {}), ...opts });
}

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

const dlg = document.getElementById('dlg');
let answerDlg = null; // answers the question on screen
dlg.addEventListener('close', () => { if (!dlg.open) { answerDlg?.(dlg.returnValue === 'yes'); answerDlg = null; } });
function ask(msg, yes = 'Hapus') {
  if (!dlg.showModal) return Promise.resolve(true);
  // A question still on screen (the browser's back button was used) counts as Batal.
  if (dlg.open) { answerDlg?.(false); dlg.close(); }
  document.getElementById('dlg-msg').textContent = msg;
  document.getElementById('dlg-yes').textContent = yes;
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((resolve) => { answerDlg = resolve; });
}

/* ---------- Hong Hong, the red panda (lib/hong.js; beside the questions: lib/stage.js) ---------- */

const mascotOn = () => S.set.maskot !== false;
/** Hong Hong in a mood, or `other` when it is switched off in Pengaturan. */
const hongOr = (mood, cls = '', other = '') => (mascotOn() ? `<div class="figure${cls ? ` ${cls}` : ''}">${hong(mood)}</div>` : other);
/** The picture on a screen where there is nothing to show; without Hong Hong a hanzi in its practice grid. */
const emptyArt = (mood, char, cls = '') => hongOr(mood, '', `<div class="tzg"><span${cls && ` class="${cls}"`}>${char}</span></div>`);
/**
 * A result: Hong Hong, the number, and what it means (html). `pct` says how good it is, and with that the mood;
 * from 80 on there is confetti (`party`). A passed test bears a seal, 合格. lib/stage.js plays it when the result
 * comes on the screen.
 */
const scoreHtml = (num, title, text, pct, { cls = '', mark = '', party = pct >= 80, seal = false } = {}) => `<div class="score${cls && ` ${cls}`}" data-cheer="${party ? 1 : ''}">${hongOr(moodOf(pct), 'cheer', mark)}${num === '' ? '' : `<b>${num}</b>`}<div><h2>${title}</h2><p class="muted">${text}</p></div>${seal ? '<span class="seal hz" lang="zh-CN" aria-hidden="true">合格</span>' : ''}</div>${weekHtml()}`;
/** Days in a line (lib/days.js), each a circle with a tick when something was learned on it; `open` is drawn in the one of today until then. */
const daysHtml = (days, open = '') => `<ol class="days" aria-hidden="true">${days.map((d) => `<li class="${d.learned ? 'ok' : ''}${d.now ? ' now' : ''}"><i>${d.learned ? icon('check') : d.now ? open : ''}</i>${d.name}</li>`).join('')}</ol>`;
/** The first result of a day that made the streak longer: the days in a row, and the last seven of them. */
function weekHtml() {
  const n = streakNow();
  if (!grown || n < 2) return '';
  grown = false;
  return `<section class="week" data-from="${n - 1}"><p><b>${n}</b> hari beruntun</p>${daysHtml(daysFrom(addDays(localDay(), -6), 7, S.streak, allLogs(S)))}</section>`;
}
/** A result with a list under it is seen from its top, with the focus on its main button for Enter. */
const fromTop = () => { $('#again').focus({ preventScroll: true }); window.scrollTo(0, 0); };
/** On Beranda it waves and says hello; a tap says it aloud. Without Hong Hong the words alone. */
function helloHtml() {
  const g = greeting(new Date().getHours(), { goal: S.set.goal, done: S.log?.[localDay()]?.[0] || 0 });
  return `<button type="button" class="hello" data-say="${esc(g.zh.replace('！', ''))}" data-py="${esc(g.py)}">${hongOr('sapa')}<span${mascotOn() ? ' class="bubble"' : ''}><small>${esc(g.py)}</small><b class="hz" lang="zh-CN">${esc(zh(g.zh, g.py))}</b><small>${esc(g.id)}</small></span></button>`;
}

/* ---------- speech ---------- */

// The device voice chosen in Pengaturan, by its id. Every device has other voices, so this is not synced.
const VOICE_KEY = 'kartu-mandarin.suara';
const chosenVoice = () => { try { return localStorage.getItem(VOICE_KEY) || ''; } catch (e) { return ''; } };
let phoneVoices = null; // asked again when the app comes back, as a voice may have been installed
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** The phone's voices. It answers once it is connected to its speech engine: a moment after the start, or after another engine was chosen. */
async function askPhone() {
  try { await Plugins.KartuVoice?.reconnect?.(); } catch (e) { /* stays with the engine it has */ }
  for (let i = 0; i < 16; i++) {
    try { const r = await Plugins.TextToSpeech.getSupportedVoices(); if (r?.voices) return mandarinVoices(r.voices, true); } catch (e) { /* not connected yet */ }
    await pause(250);
  }
  phoneVoices = null;
  return [];
}
/** The voices of this device that speak Mandarin, the most natural first (lib/voice.js). */
const webVoices = () => mandarinVoices(window.speechSynthesis?.getVoices());
async function deviceVoices() {
  if (!NATIVE) return webVoices();
  phoneVoices ||= askPhone();
  return phoneVoices;
}

let warnedVoice = false;
const noVoice = (msg) => { if (!warnedVoice) toast(msg); warnedVoice = true; };
let turn = 0;
/** The voice is at characters `at` to `to` of what is being said (lib/follow.js lights them up). */
const sayingWord = (at, to) => document.dispatchEvent(new CustomEvent('kartu:word', { detail: { at, to } }));
let ranged = false; // the phone's voice has been asked to tell where it is
/** Reads `text`; `kind` is the speaker of a dialogue (lib/voice.js). */
async function speak(text, slow = 0, kind = '') {
  if (!text) return;
  stopFiles();
  const mine = ++turn;
  const rate = slow || S.set.rate || 0.8;
  const id = chosenVoice();
  if (NATIVE && Plugins.TextToSpeech) {
    const tts = Plugins.TextToSpeech;
    const how = { text, lang: 'zh-CN', rate, pitch: actorVoice([], null, kind).pitch, volume: 1, category: 'playback' };
    const voice = id && (await deviceVoices()).find((v) => v.id === id);
    // Waits for the speech engine when it is not connected yet, unless something else is to be said by then.
    const read = async (o) => {
      for (let i = 0; mine === turn; i++) {
        try { await tts.speak(o); return; } catch (e) { if (e?.code !== 'UNAVAILABLE' || i >= 12) throw e; }
        await pause(250);
      }
    };
    if (!ranged) {
      ranged = true;
      try { Promise.resolve(tts.addListener('onRangeStart', (r) => sayingWord(r.start, r.end))).catch(() => {}); } catch (e) { /* no words light up */ }
    }
    try {
      await tts.stop().catch(() => {});
      if (voice) { try { await read({ ...how, voice: voice.at }); return; } catch (e) { /* no internet, or removed: the phone's own voice */ } }
      await read(how);
    } catch (e) { noVoice('Suara Mandarin belum terpasang. Unduh di Setelan ponsel → Text-to-speech.'); }
    return;
  }
  const synth = window.speechSynthesis;
  if (!synth) { toast('Peramban ini tidak dapat membacakan teks.'); return; }
  synth.cancel();
  const voices = webVoices(); // no await before the first speak(): an iPhone allows it only right after a tap
  // Resolves when the voice has finished, so a recording can be played right after it; false when it failed.
  const read = (v, pitch) => new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = rate;
    u.pitch = pitch;
    if (v) u.voice = v.raw;
    u.onboundary = (e) => { if (mine === turn && e.name !== 'sentence') sayingWord(e.charIndex, e.charIndex + (e.charLength || 1)); };
    u.onend = () => resolve(true);
    u.onerror = (e) => resolve(e?.error === 'interrupted' || e?.error === 'canceled');
    synth.speak(u);
    setTimeout(() => resolve(true), 1500 + text.length * 600);
  });
  const online = navigator.onLine !== false;
  const { voice, pitch } = actorVoice(voices, pickVoice(voices, id, online), kind, id, online);
  if (!voice && synth.getVoices().length) noVoice('Perangkat ini belum punya suara Mandarin. Pelafalan mungkin kurang tepat.');
  if (!(await read(voice, pitch)) && voice?.net) { const own = actorVoice(voices, pickVoice(voices, '', false), kind, '', false); await read(own.voice, own.pitch); } // the internet failed: a voice of the device itself
}
/** Who says something in a dialogue ({ voice, rec }), for a listen button. */
const byAttr = (by) => `${by?.voice ? ` data-kind="${by.voice}"` : ''}${by?.rec ? ` data-spoken="${esc(by.rec)}"` : ''}`;
/** A listen button. With the pinyin `p`, a word is played from recordings of exactly that reading; `by`: who says it in a dialogue. */
const sayBtn = (text, cls = 'icon plain', p = '', by = null) => `<button type="button" class="${cls}" data-say="${esc(text)}"${p ? ` data-py="${esc(p)}"` : ''}${byAttr(by)} aria-label="Dengarkan ${esc(text)}${p ? ` (${esc(p)})` : ''}">${icon('sound')}</button>`;

/* ---------- recorded pronunciation (see lib/audio.js and scripts/audio.js) ---------- */

let AUDIO_INDEX = null;
const audioIndex = () => AUDIO_INDEX || (AUDIO_INDEX = fetch('audio/index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
// Recordings are fetched whole and played from memory: the service worker can then keep them
// for offline use, and a word heard again starts at once. Up to 300 are kept in memory.
const fileBlobs = new Map(); // url → Promise<object URL>
function fileUrl(u) {
  let got = fileBlobs.get(u);
  if (got) { fileBlobs.delete(u); fileBlobs.set(u, got); return got; }
  got = fetch(u).then((r) => { if (!r.ok) throw new Error('audio'); return r.blob(); }).then((b) => URL.createObjectURL(b));
  got.catch(() => fileBlobs.delete(u));
  fileBlobs.set(u, got);
  if (fileBlobs.size > 300) {
    const [oldest, url] = fileBlobs.entries().next().value;
    fileBlobs.delete(oldest); url.then((x) => URL.revokeObjectURL(x), () => {});
  }
  return got;
}
const planUrls = (plan) => (plan.word ? [`audio/w/${encodeURIComponent(plan.word)}.mp3`] : plan.syl.map((k) => `audio/s/${k}.mp3`));
/** Loads the recordings of word `h` read as `p` ahead of time, so pressing play starts at once. */
async function preloadSay(h, p) {
  if (S.set.voice === 'tts' || !p || !h) return;
  const plan = audioPlan(h, p, await audioIndex());
  if (plan) planUrls(plan).forEach((u) => fileUrl(u).catch(() => {}));
}
let playingFiles = null;
function stopFiles() { if (playingFiles) playingFiles.forEach((a) => a.pause()); playingFiles = null; }
async function playFiles(urls, rate = 1, begin = null) {
  stopFiles();
  window.speechSynthesis?.cancel();
  const token = {};
  playingFiles = [];
  playingFiles.token = token;
  // A number in `urls` is a pause in milliseconds (between the phrases of a sentence).
  const srcs = await Promise.all(urls.map((u) => (typeof u === 'number' ? u : fileUrl(u))));
  if (playingFiles?.token !== token) return;
  const els = srcs.map((u) => { if (typeof u === 'number') return u; const a = new Audio(u); a.preload = 'auto'; a.playbackRate = rate; a.preservesPitch = true; return a; });
  playingFiles = els.filter((a) => typeof a !== 'number');
  const mine = playingFiles;
  // Load every piece first, so the syllables of a word follow each other without gaps.
  await Promise.all(mine.map((a) => (a.readyState >= 3 ? null : new Promise((ok, bad) => { a.oncanplaythrough = ok; a.onerror = () => bad(new Error('audio')); setTimeout(ok, 2500); }))));
  for (const [k, a] of els.entries()) {
    if (playingFiles !== mine) return;
    if (typeof a === 'number') { await new Promise((ok) => setTimeout(ok, a / rate)); continue; }
    begin?.(k);
    await new Promise((ok, bad) => { a.onended = ok; a.onerror = () => bad(new Error('audio')); a.play().catch(bad); });
  }
}

/* ---------- the recorded voices of the dialogues (lib/spoken.js, scripts/voice.py) ---------- */

// The APK does not bring them along: it fetches those of the commit it was built from, which go with its texts.
const VOICES = (at) => `https://raw.githubusercontent.com/joseyap124/Kartu-Mandarin/${at}/web/voice/`;
const packs = new Map(); // chapter → Promise of its recordings, null when there are none or they cannot be had
const packKept = () => caches.open('kartu-mandarin-voice-v1').catch(() => null);
const opened = new Set(); // what was opened since the start, or had a sentence chosen: only for this are recordings fetched, the drills make do with what is there
async function getPack(id) {
  VOICE_INDEX ||= await loadOnce('voice.json');
  const digest = VOICE_INDEX?.[id];
  if (!digest) return null;
  const at = new URL(`voice/${id}.bin`, document.baseURI).href;
  const cache = await packKept();
  const kept = await cache?.match(`${at}?v=${digest}`);
  if (kept) return openPack(await kept.arrayBuffer());
  try {
    if (!opened.has(id)) throw new Error('voice');
    let r = await fetch(NATIVE ? `${VOICES(BUILD?.commit || 'main')}${id}.bin` : `${at}?v=${digest}`);
    if (NATIVE && !r.ok) r = await fetch(`${VOICES('main')}${id}.bin`);
    if (!r.ok) throw new Error('voice');
    const buf = await r.arrayBuffer();
    const pack = openPack(buf);
    try { await cache.delete(at, { ignoreSearch: true }); await cache.put(`${at}?v=${digest}`, new Response(buf)); } catch (e) { /* no room: used now, not kept */ }
    return pack;
  } catch (e) {
    // Without internet those of an earlier version will do: a sentence that has changed since is not among them.
    const old = await cache?.match(at, { ignoreSearch: true });
    if (old) return openPack(await old.arrayBuffer());
    throw e;
  }
}
let VOICE_INDEX = null;
/** The recordings of the chapter `id`. */
function voicesOf(id) {
  if (!packs.has(id)) {
    packs.set(id, getPack(id).catch(() => null).then((p) => { if (!p) packs.delete(id); return p; }));
    if (packs.size > 24) packs.delete(packs.keys().next().value);
  }
  return packs.get(id);
}
/** Gets the recordings of a chapter as soon as it is opened, so that its first sentence starts at once. */
const readyVoices = (id) => readyPacks(packsOf(id));
function readyPacks(ids) { return Promise.all([...new Set(ids)].map((x) => { opened.add(x); return voicesOf(x); })); }
/** The same for sentences that are about to be shown ({ rec }). */
const readySents = (list) => { if (!navigator.connection?.saveData) readyPacks(list.filter((s) => s?.rec).map((s) => s.rec.split('|')[0])); };
/** The same for the examples on cards. */
const readyCards = (...cards) => readySents(cards.filter((c) => c?.ex).map((c) => ({ rec: onCard(c) })));
const late = new Set(); // chapters whose recordings were waited for in vain; they are used as soon as they are there
/** Plays the recording of a sentence; false when there is none, and the device voice is to read it. */
async function playSpoken(zh, slow, rec) {
  const [id, who] = rec.split('|');
  stopFiles();
  window.speechSynthesis?.cancel();
  const mine = playingFiles = [];
  // Whoever has just pressed the button waits no longer than this for a slow connection, and only once.
  const pack = await Promise.race([voicesOf(id), pause(late.has(id) ? 0 : 2500).then(() => late)]);
  if (pack === late) late.add(id); else late.delete(id);
  if (playingFiles !== mine) return true; // something else is to be heard by now
  const cut = pack && pack !== late && spoken(pack, who, zh);
  if (!cut) return false;
  const url = URL.createObjectURL(new Blob([new Uint8Array(pack.buf, cut.from, cut.to - cut.from)], { type: 'audio/mpeg' }));
  const a = new Audio(url);
  a.playbackRate = paceOf(slow || S.set.rate || 0.8);
  a.preservesPitch = true;
  mine.push(a);
  let k = -1; let frame = 0;
  const follow = () => {
    const next = cut.marks.findIndex(([, t], n) => n > k && t > a.currentTime) - 1;
    const now = next < -1 ? cut.marks.length - 1 : next;
    if (now > k) { k = now; sayingWord(cut.marks[k][0], cut.marks[k + 1]?.[0] ?? zh.length); }
    frame = requestAnimationFrame(follow);
  };
  try {
    await new Promise((ok, bad) => { a.onended = ok; a.onpause = ok; a.onerror = () => bad(new Error('audio')); a.play().then(() => { frame = requestAnimationFrame(follow); }, bad); });
  } finally { cancelAnimationFrame(frame); URL.revokeObjectURL(url); }
  return true;
}

let sounds = 0;
let pressed = null; // the listen button that asked for the sound
/** A sound that was cut off by the next one, or that the browser holds back until something was tapped: nothing is wrong with it. */
const cutOff = (e) => e?.name === 'AbortError' || e?.name === 'NotAllowedError';
const silent = () => document.dispatchEvent(new Event('kartu:said'));
/** Plays something. `kartu:say` tells what (Hong Hong talks along, and tests see it), `kartu:said` that the last sound is over. */
async function sounding(detail, play) {
  const mine = ++sounds;
  document.dispatchEvent(new CustomEvent('kartu:say', { detail: { ...detail, from: pressed } }));
  pressed = null;
  try { await play(); } finally { if (mine === sounds) silent(); }
}
/**
 * Says word `h` read as `p`: a recording of the whole word or of each syllable of `p` when
 * there is one (Pengaturan → Sumber suara), otherwise the device voice. Sentences go to speak().
 */
const say = (h, p, slow = 0) => sounding({ h, p }, async () => {
  if (S.set.voice !== 'tts' && p) {
    const plan = audioPlan(h, p, await audioIndex());
    if (plan) {
      try { await playFiles(planUrls(plan), slow ? 0.7 : 1); return; } catch (e) { if (e?.name === 'AbortError') return; /* missing or blocked: use the device voice */ }
    }
  }
  await speak(h, slow);
});
/** Says one syllable ("ma2") from its recording: the sounds of the Pinyin lessons, which are no words the device voice could read. */
const sayKey = (key) => sounding({ h: key, p: key }, () => playFiles([`audio/s/${key}.mp3`]).catch((e) => { if (!cutOff(e)) toast('Suara ini belum bisa diputar. Periksa sambungan internet Anda.'); }));
/**
 * Says a sentence. Its words `words` ([[hanzi, pinyin], ...], from the graded readings) are put
 * together from recordings when Pengaturan → Suara kalimat asks for it and every word has one;
 * otherwise, and by default, the device voice reads `zh`, which sounds more natural. `by`: who speaks in a dialogue,
 * { voice, rec }: that is played from the recording of this speaker.
 */
const saySentence = (zh, words, slow = 0, by = null) => sounding({ h: zh, sentence: true }, async () => {
  if (by?.rec) {
    try { if (await playSpoken(zh, slow, by.rec)) return; } catch (e) { if (cutOff(e)) return; /* cannot be played here: the device voice */ }
  }
  if (S.set.sentVoice === 'rec' && words?.length) {
    const plan = sentencePlan(words, await audioIndex());
    if (plan) {
      // Which word of the sentence begins with each recording.
      const at = []; let n = 0;
      for (const [w] of words) { if (/\p{Script=Han}/u.test(w)) at.push([n, n + w.length]); n += w.length; }
      const urls = []; const word = [];
      for (const x of plan) { if (!x.pause) word[urls.length] = at.shift(); urls.push(...(x.pause ? [x.pause] : planUrls(x))); }
      try { await playFiles(urls, slow && slow < 1 ? 0.7 : 1, (k) => { if (word[k]) sayingWord(...word[k]); }); return; } catch (e) { if (e?.name === 'AbortError') return; /* missing or blocked: use the device voice */ }
    }
  }
  await speak(zh, slow, by?.voice);
});
/** Reads a text aloud, paragraph by paragraph; `by`: who says each of them in a dialogue. */
async function sayText(ps, by = []) {
  for (const [k, para] of ps.entries()) {
    const mine = sounds + 1;
    await saySentence(para.map((s) => s[0]).join(''), null, 0, by[k]);
    await pause(250);
    if (mine !== sounds) return; // something else is to be heard by now
  }
}
/** A listen button for a sentence with its words, so it can be said from recordings. */
const sentBtn = (s, cls = 'icon plain') => `<button type="button" class="${cls}" data-say="${esc(s.zh)}" data-sw="${esc(JSON.stringify(s.words || []))}"${byAttr(s)} aria-label="Dengarkan kalimat">${icon('sound')}</button>`;

/* ---------- router ---------- */

let cleanup = null;
// Going back returns to where the page was scrolled. Each history entry gets a number in its
// state; a new page has none yet, so only back and forward restore a position.
const scrollAt = new Map(); // history entry number → scrollY
let entry = null; let nextEntry = Date.now();
// By hand (route): the browser would do it a moment too early, on the page that is just being left.
history.scrollRestoration = 'manual';
// Loaded again (a newer version, or by hand) the page comes back where it was.
if (Number.isFinite(history.state?.k) && history.state.y) scrollAt.set(history.state.k, history.state.y);
const keepPlace = () => { if (entry !== null && history.state?.k === entry) history.replaceState({ ...history.state, y: Math.round(window.scrollY) }, ''); };
addEventListener('beforeunload', keepPlace); // at `pagehide` it is too late: the next page has its state already
document.addEventListener('visibilitychange', () => { if (document.hidden) keepPlace(); }); // the browser may drop a page nobody looks at
const KEEP_SCROLL = ['', 'mine', 'library', 'deck', 'search', 'read', 'readp', 'stats', 'latihan', 'word', 'simak', 'tb', 'tbp', 'bab'];
let routeName = null; let searchTrail = false; let searchKeep = false; let pendingQuery = null;
// A screen with unsaved typing or answers not marked yet asks before it is left, whichever way out is
// taken (←, Android's back button, the browser's): { msg, dirty(), keep(), drop() }.
let guard = null;
let shown = ''; // the address of the screen that is drawn
let leaving = false; // the question of the guard is open
async function leave() {
  if (leaving) return; // the address is looked at again once the question is answered
  // A shared text may change the address before the first screen is drawn: the start draws it, and it is there already when this event comes in after that.
  if (!started || (routeName !== null && location.hash === shown && history.state?.k === entry)) return;
  const byTab = tabbed === location.hash;
  tabbed = null;
  if (guard?.dirty()) {
    leaving = true;
    const yes = await ask(guard.msg, 'Keluar');
    leaving = false;
    if (!yes) { if (location.hash !== shown) history.pushState({ k: entry }, '', shown || '#'); return; }
    guard?.drop?.();
  }
  if (sameMap()) return;
  // A question or menu of the screen being left goes with it (the browser's back button).
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  if (turned) return;
  turned = true;
  const nav = document.getElementById('tabbar');
  const bar = (hash) => TAB_OF[depth(hash)[0]];
  nav.classList.toggle('stay', Boolean(bar(shown) && bar(location.hash)));
  const way = byTab ? 'ganti' : wayTo(); const before = picked(); const beside = way === 'ganti';
  const anew = !Number.isFinite(history.state?.k); // not gone back to
  const menu = menuAt(location.hash); const opened = anew && menu !== null && menu !== menuAt(shown);
  const from = depth(shown)[0]; const old = beside && menu === 'new' && !nav.hidden ? nav.cloneNode(true) : null;
  turnTo(way, (sliding) => {
    turned = false;
    // Another level of the same menu: the row of levels stays under the finger.
    const ready = route(sliding, beside && anew && !opened && Boolean($('.top.podium')));
    if (opened && way !== 'mundur') openMenu(menu, beside, ready); else if (beside) settle(before);
    if (old) sinkBar(old); else if (beside && from === 'new' && !nav.hidden) move(nav, [{ transform: 'translateY(110%)' }, { transform: 'none' }], 240);
    return ready;
  });
}
/** Which of the five menus an address names ('' is Beranda), or null. */
const menuAt = (hash) => { const [name, id] = hash.replace(/^#\/?/, '').split('/'); return MENUS.includes(name) && id !== 'saya' ? name : null; };
let tabbed = null; // the address of the tab that was tapped just now: a tab never slides in, also from a page deeper in
document.getElementById('tabbar').addEventListener('click', (e) => { tabbed = e.target.closest('a')?.hash ?? null; });
/** A menu was opened: Hong Hong plays its scene. `beside`: from its tab, so that nothing slides; then what is on it arrives (lib/arrive.js). */
function openMenu(menu, beside, ready) {
  const podium = $('.top.podium');
  if (podium) perform(podium.dataset.act, podium.querySelector('.hong')); else if (beside) perform('sapa', $('.hello .hong'));
  if (!beside) return;
  const here = entry;
  if (menu !== 'bab' || !ready) arrive(menu, app);
  if (menu === 'read' || menu === 'bab') ready?.then(() => { if (entry === here) arrive(menu === 'bab' ? 'bab' : 'stories', app); });
}
/** Set baru has no bar at the bottom: a picture of it goes down, as it is gone at once. */
function sinkBar(old) {
  if (calm()) return;
  old.removeAttribute('id'); old.classList.remove('stay'); old.setAttribute('aria-hidden', 'true'); old.inert = true;
  document.body.append(old);
  move(old, [{ transform: 'none' }, { transform: 'translateY(110%)' }], 260, { easing: 'cubic-bezier(.4, 0, .8, .6)', fill: 'both' }).then(() => old.remove());
}
let turned = false; // the next screen is on its way; it is drawn from the address as it is then
let started = false; // the first screen is drawn, or on its way to another address (firstScreen)
/** Which tab of the app and which level (or folder) is picked, counted from the left; -1: none. */
const picked = () => [['', 'mine', 'bab', 'read', 'latihan'].indexOf(routeName), $$('.tools.levels a').findIndex((a) => a.hasAttribute('aria-current'))];
/** Between two tabs or levels nothing slides or fades: what belongs to the new one is there at once and only settles in, from the side it lies on. */
function settle([tab, level]) {
  const [t, l] = picked();
  const dx = 16 * Math.sign(t - tab || l - level);
  if (dx) $$(t === tab ? '.page > :not(.levels)' : '.page').slice(0, 12).forEach((el) => move(el, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], 180));
}
// How deep a page lies: the tabs, what they open, what that opens, and so on down to the study modes.
const DEPTH = { '': 0, mine: 0, bab: 0, read: 0, latihan: 0, deck: 2, readp: 2, tbp: 2, word: 3, edit: 3, new: 3, readnew: 3 };
function depth(hash) {
  const [name, id = ''] = hash.replace(/^#\/?/, '').split('/');
  return [name, STUDY.includes(name) ? 4 : name === 'read' && id === 'saya' ? 1 : DEPTH[name] ?? 1];
}
/** Which way the next screen lies: back in the history or up, deeper in, or beside this one (another tab, another level, or Set baru and where it was opened). */
function wayTo() {
  const [from, a] = depth(shown); const [to, b] = depth(location.hash);
  if (a + b === 0 || (from === to && a === b && a < 2) || (to === 'new' && TAB_OF[from]) || (from === 'new' && TAB_OF[to])) return 'ganti';
  const k = history.state?.k;
  if (Number.isFinite(k) && k !== entry) return k < entry ? 'mundur' : 'maju';
  return b < a ? 'mundur' : 'maju';
}
// What is typed in a form is also kept when Android closes the app in the background, and is there
// again the next time that form is opened: { address of the form: what it held }.
const DRAFT_KEY = 'kartu-mandarin.draft';
const drafts = () => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null') || {}; } catch (e) { return {}; } };
function putDraft(hash, data) {
  const all = drafts();
  if (data) all[hash] = data; else delete all[hash];
  try { if (Object.keys(all).length) localStorage.setItem(DRAFT_KEY, JSON.stringify(all)); else localStorage.removeItem(DRAFT_KEY); } catch (e) { /* storage full */ }
}
/** Guards the form on this screen: read() returns what it holds. Returns the draft kept for it, if any. */
function guardForm(read) {
  const hash = location.hash;
  const clean = JSON.stringify(read());
  const dirty = () => JSON.stringify(read()) !== clean;
  guard = {
    dirty, msg: 'Keluar tanpa menyimpan? Yang sudah Anda ketik akan hilang.',
    keep: () => putDraft(hash, dirty() ? read() : null), drop: () => putDraft(hash, null),
  };
  return drafts()[hash] || null;
}
/** After saving: the form may be left without a question. */
const formSaved = () => { guard?.drop?.(); guard = null; };

/**
 * Draws the screen of the address, and scrolls it to where it was when it is gone back to. `sliding`: it does not come
 * in by itself. `stay`: it is the same one again (redraw). Returns a promise when the screen has to wait for its data.
 */
function route(sliding = false, stay = false) {
  const bab = BAB_SET.exec(location.hash.split('/')[1])?.[1];
  if (bab && !babDeck(bab)) { // opened anew in a study mode of a chapter: its words are known once the lessons are there
    const here = location.hash; const lv = levelIn(bab);
    if (LESSONS[lv]) { location.replace(`#bab/${lv}`); return undefined; }
    return loadLessons(lv || 1).then((all) => (location.hash !== here ? undefined : all.length && lv ? route(sliding, stay) : location.replace(`#bab/${lv || 1}`)));
  }
  // Web: a new version took over while this page still runs the one before (theme.js). The app starts anew,
  // so it does not go on with data files of another version.
  if (window.newerVersion && !SHARED && pendingQuery === null) {
    const y = scrollAt.get(history.state?.k);
    if (y && history.state.k !== entry) history.replaceState({ ...history.state, y }, '');
    location.reload(); return undefined;
  }
  release(); // what still moves on the screen that goes
  guard = null;
  shown = location.hash;
  document.body.classList.remove('hwdock');
  if (entry !== null) { scrollAt.set(entry, window.scrollY); if (scrollAt.size > 60) scrollAt.delete(scrollAt.keys().next().value); }
  const known = Number.isFinite(history.state?.k);
  if (!known) history.replaceState({ ...(history.state || {}), k: nextEntry++ }, '');
  entry = history.state.k;
  if (cleanup) { cleanup(); cleanup = null; }
  dropRec();
  hwRepaint = null;
  const [name, id] = location.hash.replace(/^#\/?/, '').split('/');
  const deck = id && id !== 'all' ? deckById(id) : null;
  if (id && id !== 'all' && !deck && !['new', 'word', 'read', 'readp', 'latihan', 'susun', 'dikte', 'ujian', 'simulasi', 'mine', 'simak', 'dengarp', 'artik', 'tb', 'tbp', 'tbq', 'pasnada', 'sandhi', 'liang', 'bab', 'langkah'].includes(name)) { location.replace('#'); return undefined; }
  // A study mode of a set without cards (all deleted, or an old link) shows the set and its empty state.
  if (deck && !deck.cards.length && ['flash', 'learn', 'test', 'match', 'listen', 'tones', 'write'].includes(name)) { location.replace(setPage(deck)); return undefined; }
  const y = stay ? window.scrollY : known && KEEP_SCROLL.includes(name || '') ? scrollAt.get(entry) || 0 : 0;
  window.scrollTo(0, 0);
  const views = { mine: mineView, library: libraryView, deck: (d) => (d.bab ? location.replace(setPage(d)) : d.virtual ? hardView(d) : deckView(d)), edit: editView, new: editView, flash: flashView, learn: learnView, test: testView, match: matchView, listen: listenView, tones: tonesView, write: writeView, review: reviewView, settings: settingsView, search: searchView, word: wordView, stats: statsView, read: readListView, readp: readView, readnew: readNewView, latihan: practiceView, susun: susunView, dikte: dikteView, ujian: ujianView, simulasi: mockView, simak: simakView, dengarp: dengarView, artik: artikView, tb: gramListView, tbp: gramPointView, tbq: gramQuizView, pasnada: pasnadaView, sandhi: sandhiView, liang: liangView, bab: babView, langkah: langkahView };
  // Cari Kata keeps its query only when coming back to it (Back, or ← from a word opened from it).
  searchKeep = name === 'search' && (known || (routeName === 'word' && searchTrail));
  searchTrail = name === 'word' && (searchTrail || routeName === 'search');
  routeName = name || '';
  studyNow = STUDY.includes(name);
  document.body.classList.toggle('study', studyNow);
  if (S.welcome && !name) { welcomeView(); drawTabs('welcome'); paintBars(); return undefined; }
  const ready = (views[name] || homeView)(deck, id);
  showPicked();
  drawTabs(name || '');
  paintBars();
  // Where the browser cannot slide two screens past each other (turnTo), the new one comes in by itself.
  app.classList.remove('enter');
  if (!sliding) { void app.offsetWidth; app.classList.add('enter'); }
  const place = () => { if (y) window.scrollTo(0, y); return window.scrollY; };
  const at = place();
  if (!ready?.then) return undefined;
  // It says "Memuat…" until its data is there (`.wait`). What comes after that was seen fades in, in its place.
  const now = entry; const hold = $('.wait')?.parentElement;
  let seen = false;
  requestAnimationFrame(() => requestAnimationFrame(() => { seen = true; }));
  return ready.then(() => {
    if (entry !== now) return;
    if (window.scrollY === at) place();
    if (seen && hold) move(hold.isConnected ? hold : $('.page'), [{ opacity: 0 }, { opacity: 1 }], 160, { easing: 'linear' });
  });
}
/** The same screen once more, because what it shows has changed: nothing moves, and it stays where it is scrolled to. */
const redraw = () => route(true, true);
/** A row of tabs wider than the screen starts at the tab that is picked. */
function showPicked() {
  $$('.tools.levels').forEach((row) => {
    const tab = row.querySelector('[aria-current=page]');
    if (!tab || row.scrollWidth <= row.clientWidth) return;
    const [a, b] = [row, tab].map((el) => el.getBoundingClientRect());
    if (b.right > a.right - 16 || b.left < a.left + 16) row.scrollLeft += b.left + b.width / 2 - a.left - a.width / 2;
  });
}
/* Bottom navigation (as in the Quizlet and Knowt apps): only on the top-level pages, never inside a study mode. */
const STUDY = ['flash', 'learn', 'test', 'match', 'listen', 'tones', 'write', 'review', 'susun', 'dikte', 'artik', 'dengarp', 'ujian', 'simulasi', 'tbq', 'pasnada', 'sandhi', 'liang', 'langkah'];
const TAB_OF = { '': 'home', search: 'home', stats: 'home', settings: 'home', mine: 'mine', library: 'mine', bab: 'bab', read: 'read', latihan: 'latihan', tb: 'latihan' };
function drawTabs(name) {
  const nav = document.getElementById('tabbar');
  const cur = TAB_OF[name];
  document.body.classList.toggle('tabs', Boolean(cur));
  if (!nav) return;
  if (!cur) { nav.hidden = true; nav.innerHTML = ''; tabWas = ''; return; }
  const t = (k, href, ic, label) => `<a href="${href}"${k === cur ? ' aria-current="page"' : ''}><i>${icon(ic)}</i><span>${label}</span></a>`;
  nav.innerHTML = `${t('home', '#', 'home', 'Beranda')}${t('mine', '#mine', 'cards', 'Set saya')}${t('bab', '#bab', 'path', 'Belajar')}${t('read', '#read', 'read', 'Bacaan')}${t('latihan', '#latihan', 'test', 'Latihan')}`;
  nav.hidden = false;
  if (tabWas && tabWas !== cur) playIcon(nav.querySelector('[aria-current=page] svg'));
  tabWas = cur;
}
let tabWas = '';
// The on-screen keyboard pushes fixed bars up; hide the tab bar while typing.
// The bar comes back a moment after typing ends, so a tap on a button just above it (Pulihkan
// under the paste box) lands on the button, not on the bar appearing under the finger.
let typingOff = 0;
document.addEventListener('focusin', (e) => { if (e.target.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea')) { clearTimeout(typingOff); document.body.classList.add('typing'); } });
document.addEventListener('focusout', () => { clearTimeout(typingOff); typingOff = setTimeout(() => document.body.classList.remove('typing'), 400); });
app.addEventListener('animationend', (e) => { if (e.target.parentElement === app) app.classList.remove('enter'); });
window.addEventListener('hashchange', leave);

// Set baru keeps its title and Simpan at the top of the screen; Hong Hong is scrolled away with the rest of the stage.
addEventListener('scroll', () => { $('.podium[data-act=buat]')?.classList.toggle('stuck', window.scrollY > 24); }, { passive: true });

app.addEventListener('click', (e) => {
  const actor = e.target.closest('.actor');
  if (actor) { perform(actor.closest('.podium').dataset.act, actor.firstElementChild); return; }
  const s = e.target.closest('[data-say]');
  if (s) {
    e.preventDefault(); e.stopPropagation();
    pressed = s;
    const by = { voice: s.dataset.kind, rec: s.dataset.spoken };
    if (by.rec && s.closest('.sents, .ex')) opened.add(by.rec.split('|')[0]); // a sentence chosen on a card or on the page of a word
    if (s.dataset.sw) { let w = null; try { w = JSON.parse(s.dataset.sw); } catch (x) { /* plain text */ } saySentence(s.dataset.say, w, 0, by); } else if (s.dataset.py) say(s.dataset.say, s.dataset.py); else saySentence(s.dataset.say, null, 0, by);
  }
});

/* ---------- first run: pick a level and a daily goal ---------- */

const LEVEL_WORDS = [300, 200, 500, 1000, 1600, 1800];
const LEVEL_HINT = ['Baru mulai belajar', 'Sudah kenal kata-kata dasar', 'Bisa bercakap sederhana', 'Bisa membaca teks pendek', 'Bisa membaca artikel umum', 'Hampir lancar'];
const ob = { step: 1, lv: 0, busy: false };
function welcomeView() {
  if (ob.busy) return;
  const page = (body) => { app.innerHTML = `<div class="welcome">${body}</div>`; };
  if (ob.step === 1) {
    page(`${hongOr('bicara', 'big', '<img class="wlogo" src="icons/icon-192.png" width="88" height="88" alt="">')}
      <h1>Selamat datang di Xiaoka <span class="hz" lang="zh-CN">小卡</span></h1>
      <p class="muted">Hanzi mana yang ingin dipelajari? Pilihan ini bisa diubah kapan saja di Pengaturan.</p>
      <div class="wopts">${[['simp', '学习 汉字', 'Sederhana', 'Tiongkok daratan, Singapura, dan ujian HSK', 'zh-CN'], ['trad', '學習 漢字', 'Tradisional', 'Taiwan dan Hong Kong', 'zh-Hant']].map(([v, ex, t, sub, lang]) => `<button type="button" class="wopt" data-script="${v}" aria-pressed="${(S.set.script || 'simp') === v}"><span class="fmark wide hz${v === 'trad' ? ' tc' : ''}" lang="${lang}">${ex}</span><span><b>${t}</b><small>${sub}</small></span>${icon('right')}</button>`).join('')}</div>`);
    $$('[data-script]').forEach((b) => b.addEventListener('click', () => {
      S.set.script = b.dataset.script; saveQuiet(); applyScript(); if (tradOn()) loadTrad();
      ob.step = 2; welcomeView();
    }));
    return;
  }
  if (ob.step === 2) {
    page(`<button type="button" class="icon" id="ob-back" aria-label="Kembali">${icon('back')}</button>
      <h1>Mulai dari tingkat berapa?</h1>
      <p class="muted">Semua kata tingkat itu ditambahkan ke Set saya.</p>
      <button type="button" class="wopt wtest" id="ob-test"><span class="fmark">测</span><span><b>Belum tahu? Ikuti tes singkat</b><small>Arti kata, mendengar, dan susun kalimat · sekitar 5 menit · boleh dilewati</small></span>${icon('right')}</button>
      <div class="wopts">${LEVEL_WORDS.map((n, k) => `<button type="button" class="wopt" data-lv="${k + 1}"><span class="fmark">${LEVEL_MARK[k]}</span><span><b>HSK ${k + 1}</b><small>${LEVEL_HINT[k]} · ${n} kata baru</small></span>${icon('right')}</button>`).join('')}</div>
      <button type="button" class="btn ghost wide" id="ob-skip">Lewati, coba set contoh dulu</button>`);
    $$('[data-lv]').forEach((b) => b.addEventListener('click', () => { ob.lv = Number(b.dataset.lv); ob.step = 3; welcomeView(); }));
    $('#ob-back').addEventListener('click', () => { ob.step = 1; welcomeView(); });
    $('#ob-test').addEventListener('click', async () => {
      ob.busy = true;
      app.innerHTML = '<div class="welcome"><h1>Menyiapkan tes…</h1></div>';
      await Promise.all([dictReady, loadReadings()]);
      ob.busy = false;
      ob.test = { level: 1, qs: placementQs(1), i: 0, right: 0, total: 0, asked: 0, py: false, heard: false, by: { arti: { n: 0, ok: 0 }, dengar: { n: 0, ok: 0 }, susun: { n: 0, ok: 0 } } };
      ob.step = 'test'; welcomeView();
    });
    $('#ob-skip').addEventListener('click', () => { S.welcome = false; save(); window.scrollTo(0, 0); route(); });
    return;
  }
  if (ob.step === 'test') { placementView(page); return; }
  const goals = [[10, 8, 'Santai', 'sekitar 5 menit sehari'], [20, 15, 'Normal', 'sekitar 10 menit sehari'], [40, 25, 'Serius', 'sekitar 20 menit sehari']];
  page(`<button type="button" class="icon" id="ob-back" aria-label="Kembali">${icon('back')}</button>
    <h1>Target harian</h1>
    <p class="muted">Berapa jawaban per hari? Target ini bisa diubah kapan saja di Pengaturan.</p>
    <div class="wopts">${goals.map(([g, n, t, sub], k) => `<button type="button" class="wopt" data-goal="${k}"><span class="fmark">${g}</span><span><b>${t}</b><small>${g} jawaban, ${n} kata baru · ${sub}</small></span>${icon('right')}</button>`).join('')}</div>`);
  $('#ob-back').addEventListener('click', () => { ob.step = 2; welcomeView(); });
  $$('[data-goal]').forEach((b) => b.addEventListener('click', async () => {
    const [goal, newLimit] = goals[Number(b.dataset.goal)];
    Object.assign(S.set, { goal, newLimit });
    ob.busy = true;
    app.innerHTML = `<div class="welcome">${hongOr('selesai', 'big', '<img class="wlogo" src="icons/icon-192.png" width="88" height="88" alt="">')}<h1>Menyiapkan HSK ${ob.lv}…</h1><p class="muted" id="ob-n">Mengunduh daftar kata.</p></div>`;
    await syncDecks();
    const todo = S.library.filter((e) => e.group === `HSK ${ob.lv}` && !S.decks.some((d) => d.src === e.id));
    let done = 0;
    const queue = [...todo];
    const worker = async () => {
      for (let e = queue.shift(); e; e = queue.shift()) {
        try { const deck = deckFromFile(await fetchSet(e)); if (!S.decks.some((d) => d.src === e.id)) S.decks.push(deck); } catch (err) { /* added later from Pustaka */ }
        done++;
        const n = $('#ob-n'); if (n) n.textContent = `Set ${done} dari ${todo.length}.`;
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    // The example sets repeat HSK 1 words; drop them if nothing was studied in them.
    if (S.decks.some((d) => d.src)) {
      S.decks = S.decks.filter((d) => {
        const drop = d.starter && !d.cards.some((c) => c.reps || c.lv);
        if (drop) bury(S.tomb, d);
        return !drop;
      });
    }
    S.welcome = false; ob.busy = false;
    save();
    toast(`HSK ${ob.lv} siap: ${S.decks.filter((d) => levelIn(d.src) === ob.lv).reduce((n, d) => n + d.cards.length, 0)} kata.`);
    // Home opens at its top, not where the welcome screen was scrolled to.
    window.scrollTo(0, 0);
    turnTo('maju', route);
  }));
}

/* ---------- home ---------- */

/** The days in a row, this week from Monday on, and today's answers against the daily goal: the ring of today closes with them. */
function dayCard() {
  const goal = S.set.goal || 0;
  const n = S.log?.[localDay()]?.[0] || 0;
  const full = n > 0 && n >= goal; // without a goal any answer will do
  const C = 2 * Math.PI * 11;
  const ring = pixelOn() ? `<u style="height:${Math.min(100, Math.round((n / (goal || 1)) * 100))}%"></u>` : `<svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="11"/>${n ? `<circle class="fill" cx="13" cy="13" r="11" stroke-dasharray="${((n / goal) * C).toFixed(1)} ${C.toFixed(1)}"/>` : ''}</svg>`;
  const week = daysFrom(mondayOf(localDay()), 7, S.streak, allLogs(S)).map((d) => (d.now ? { ...d, learned: full } : d));
  return `<a class="daycard" href="#stats"><p><b data-n="hari">${streakNow()}</b> hari beruntun</p><div>${daysHtml(week, ring)}${goal
    ? `<small class="goal">${full ? 'Target harian tercapai' : `Target harian: ${n} dari ${goal}`}</small>` : ''}</div></a>`;
}

/* ---------- home and Set saya (my sets, Quizlet-style folders) ---------- */

/**
 * Onboarding placement test from HSK 1 up. Each level mixes reading a word, hearing a sentence and
 * putting a sentence in order (rules in lib/placement.js: 5 questions, 3 more when unsure).
 * Pinyin and sound are optional helps on a word; the result says when they were used.
 */
function placementView(page) {
  const t = ob.test;
  const toLevel = () => { ob.step = 2; ob.test = null; welcomeView(); };
  if (t.result) {
    const lv = t.result;
    const helps = [t.py && 'pinyin', t.heard && 'suara'].filter(Boolean).join(' dan ');
    const kinds = { arti: 'Arti kata', dengar: 'Mendengar', susun: 'Susun kalimat' };
    page(`<button type="button" class="icon" id="ob-back" aria-label="Kembali">${icon('back')}</button>
      <h1>Saran: mulai dari HSK ${lv}</h1>
      <p class="muted">${t.passedAll ? 'Soal dari semua tingkat yang diuji, sampai HSK 6, sebagian besar terjawab.' : lv === 1 ? 'Soal HSK 1 belum banyak terjawab, jadi mulai dari dasar.' : `Soal HSK ${lv - 1} sebagian besar terjawab, soal HSK ${lv} belum.`}
        ${helps ? `Sebagian kata dijawab dengan bantuan ${helps}, jadi hanzinya mungkin belum semua dikenal.` : ''}</p>
      <ul class="pt-sum">${Object.entries(kinds).filter(([k]) => t.by[k].n).map(([k, name]) => `<li><span>${name}</span><b>${t.by[k].ok} dari ${t.by[k].n}</b></li>`).join('')}</ul>
      <p class="muted">Tes ini singkat dan tidak menguji berbicara atau menulis, jadi anggap sebagai perkiraan.</p>
      <button type="button" class="btn primary wide" id="pt-go">Mulai dari HSK ${lv}</button>
      <button type="button" class="btn ghost wide" id="pt-own">Pilih tingkat sendiri</button>`);
    $('#ob-back').addEventListener('click', toLevel);
    $('#pt-own').addEventListener('click', toLevel);
    $('#pt-go').addEventListener('click', () => { ob.lv = lv; ob.step = 3; ob.test = null; welcomeView(); });
    return;
  }
  const q = t.qs[t.i];
  const of = t.i < PER_LEVEL ? PER_LEVEL : EXTRA_LEVEL;
  const lang = tradOn() ? 'zh-Hant' : 'zh-CN';
  const head = `<button type="button" class="icon" id="ob-back" aria-label="Kembali">${icon('back')}</button>
    <p class="muted pt-step">Tes penempatan · bagian ${t.level} · soal ${t.i + 1} dari ${of}${t.i >= PER_LEVEL ? ' (soal tambahan)' : ''}</p>`;
  const foot = `<button type="button" class="btn ghost wide" id="pt-idk">Tidak tahu</button>
    <button type="button" class="btn ghost wide" id="pt-stop">Berhenti, pilih tingkat sendiri</button>`;
  const choices = `<div class="opts one">${(q.opts || []).map((o, k) => `<button type="button" class="opt" data-k="${k}"><span>${esc(o)}</span></button>`).join('')}</div>`;
  if (q.type === 'dengar') {
    page(`${head}
      <p class="pt-ask">Dengarkan kalimatnya. Apa artinya?</p>
      <div class="pt-help"><button type="button" class="btn primary" id="pt-play">${icon('sound')} Putar</button><button type="button" class="btn" id="pt-slow">Putar pelan</button></div>
      ${choices}${foot}`);
    $('#pt-play').addEventListener('click', () => saySentence(q.zh, q.words));
    $('#pt-slow').addEventListener('click', () => saySentence(q.zh, q.words, 0.7));
    if (t.played !== q) { t.played = q; saySentence(q.zh, q.words).catch(() => {}); }
  } else if (q.type === 'susun') {
    t.tiles ||= tilesFor(q.words);
    t.picked ||= [];
    const full = t.picked.length === t.tiles.length;
    const fly = tileFlight();
    page(`${head}
      <p class="pt-ask">Susun kata-kata ini menjadi kalimat yang berarti:</p>
      <p class="trq">${esc(q.tr)}</p>
      <div class="build" id="build" aria-label="Kalimat Anda">${t.picked.length ? t.picked.map((k, j) => `<button type="button" class="wtile hz" lang="${lang}" data-j="${j}" data-t="${k}">${esc(tileHz(t.tiles[k]))}</button>`).join('') : '<span class="muted">Ketuk kata di bawah sesuai urutan.</span>'}</div>
      <div class="bank">${t.tiles.map((x, k) => `<button type="button" class="wtile hz" lang="${lang}" data-k="${k}" ${t.picked.includes(k) ? 'disabled' : ''}>${esc(tileHz(x))}</button>`).join('')}</div>
      <button type="button" class="btn primary wide" id="pt-check" ${full ? '' : 'disabled'}>Periksa</button>
      ${foot}`);
    fly();
    $$('.bank .wtile').forEach((b) => b.addEventListener('click', () => { t.picked.push(Number(b.dataset.k)); welcomeView(); }));
    $$('#build .wtile').forEach((b) => b.addEventListener('click', () => { t.picked.splice(Number(b.dataset.j), 1); welcomeView(); }));
  } else {
    page(`${head}
      <div class="pt-word"><span class="hz" lang="${lang}">${esc(zh(q.h, q.p))}</span>${t.py ? `<span class="pt-py">${py(q.p)}</span>` : ''}</div>
      <div class="pt-help"><button type="button" class="chip" id="pt-py" aria-pressed="${t.py}">Pinyin</button>
        <button type="button" class="chip" id="pt-say" data-say="${esc(q.h)}" data-py="${esc(q.p)}">${icon('sound')} Dengarkan</button></div>
      <p class="pt-ask">Apa arti kata ini?</p>
      ${choices}${foot}`);
    $('#pt-py').addEventListener('click', () => { t.py = !t.py; welcomeView(); });
    $('#pt-say').addEventListener('click', () => { t.heard = true; });
  }
  $('#ob-back').addEventListener('click', toLevel);
  $('#pt-stop').addEventListener('click', toLevel);
  const next = () => {
    t.locked = false;
    t.tiles = null; t.picked = null;
    t.asked++;
    t.i++;
    const step = levelStep(t.right, t.i);
    if (step !== 'more') {
      const r = afterLevel(t.level, step === 'pass');
      if (r.next) Object.assign(t, { level: r.next, qs: placementQs(r.next), i: 0, right: 0 });
      else Object.assign(t, { result: r.result, passedAll: step === 'pass' });
    }
    if (ob.step === 'test') welcomeView();
  };
  const mark = (ok) => {
    t.locked = true;
    t.by[q.type].n++;
    if (ok) { t.right++; t.total++; t.by[q.type].ok++; }
  };
  const answer = (k) => {
    if (t.locked) return;
    if (q.type === 'susun') {
      const said = k === null ? null : t.picked.map((j) => t.tiles[j].w);
      const ok = !!said && orderOk(said, q.words);
      mark(ok);
      const build = $('#build');
      build.classList.add(ok ? 'ok' : 'bad');
      if (!ok) build.insertAdjacentHTML('afterend', `<div class="feedback bad">Urutan yang benar: <span class="hz" lang="${lang}">${esc(zh(q.zh))}</span></div>`);
      $$('.wtile, #pt-check, #pt-idk').forEach((b) => { b.disabled = true; });
      setTimeout(next, ok ? 600 : 2200);
      return;
    }
    const ok = k !== null && q.opts[k] === q.answer;
    mark(ok);
    $$('.opt').forEach((b) => {
      b.disabled = true;
      if (q.opts[Number(b.dataset.k)] === q.answer) b.classList.add('right');
      else if (Number(b.dataset.k) === k) b.classList.add('wrong');
    });
    setTimeout(next, ok ? 450 : 1100);
  };
  $$('.opt').forEach((b) => b.addEventListener('click', () => answer(Number(b.dataset.k))));
  $('#pt-check')?.addEventListener('click', () => answer(0));
  $('#pt-idk').addEventListener('click', () => answer(null));
}
/** One level's questions: sentences come from the graded readings when they could be loaded. */
const placementQs = (lv) => buildLevelMix(WORDS, READINGS?.length ? sentencesOf(READINGS, lv) : [], lv);

const LEVEL_MARK = ['一', '二', '三', '四', '五', '六'];
/** Folder of a deck on "Set saya": its HSK level, its library group, Buatan sendiri, or Contoh. */
function deckGroup(d) {
  if (d.starter) return 'Contoh';
  if (d.src) {
    const m = d.src.match(/^hsk(\d)-/);
    if (m) return `HSK ${m[1]}`;
    return S.library.find((e) => e.id === d.src)?.group || 'Unduhan lain';
  }
  return 'Buatan sendiri';
}
/** [[folder, decks], ...]: HSK 1–6 first, then other downloads, own sets, examples. */
function deckGroups() {
  const map = new Map();
  for (const d of S.decks) {
    const g = deckGroup(d);
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(d);
  }
  // Sets in order (adding a whole level downloads them in parallel, so S.decks may not be).
  for (const [g, ds] of map) if (/^HSK \d$/.test(g)) ds.sort((x, y) => x.src.localeCompare(y.src));
  const rank = (g) => (/^HSK \d$/.test(g) ? Number(g[4]) : g === 'Buatan sendiri' ? 60 : g === 'Contoh' ? 99 : 50);
  return [...map.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || a[0].localeCompare(b[0]));
}
const GROUP_MARK = { 'Buatan sendiri': '我', Contoh: '例', Permesinan: '机', Laboratorium: '验', Chengyu: '成' };
const folderMark = (g) => (/^HSK \d$/.test(g) ? LEVEL_MARK[Number(g[4]) - 1] : GROUP_MARK[g] || '书');

/**
 * One row for a set: its first hanzi, the title, how much of it is mastered and begun, and how many cards are due.
 * `strip` drops the "HSK n · " prefix inside a folder; `home` is the shorter row of Beranda, with the title in two parts.
 */
function deckRow(d, { strip = false, home = false } = {}) {
  const n = d.cards.length;
  const m = d.cards.filter(isMastered).length;
  const learning = d.cards.filter((c) => !isMastered(c) && (c.lv > 0 || c.reps > 0)).length;
  const dd = reviewQueue(d.cards, { newLimit: 0 }).length;
  const first = d.cards[0];
  const [part, name] = home ? titleParts(d.title) : ['', strip ? d.title.replace(/^HSK \d · /, '') : d.title];
  const meta = `<span class="meta">${home ? esc(part || `${n} kartu`) : `${n} kartu · ${m} dikuasai`}</span>`;
  return `<a class="tile row" href="#deck/${esc(d.id)}">
    <span class="mini ${first ? `t${tonePieces(first.h, 'hanzi', first.p)[0]?.tone || 0}` : ''}">${esc(first ? [...zh(first.h, first.p)][0] : '字')}</span>
    <span class="rbody">${home ? meta : ''}<h3>${esc(name)}${d.starter ? ' <span class="tag">contoh</span>' : ''}</h3>${home ? '' : meta}
    <span class="bar-p" aria-hidden="true"><i style="width:${n ? (m / n) * 100 : 0}%"></i><i style="width:${n ? (learning / n) * 100 : 0}%"></i></span></span>
    ${dd ? `<span class="due">${dd}<span class="vh"> perlu diulas</span></span>` : ''}</a>`;
}

/** Remembers the last few opened decks for "Set terakhir" on the home page. */
function markRecent(d) {
  if (d.virtual) return;
  S.recent = [d.id, ...(S.recent || []).filter((x) => x !== d.id && deckById(x))].slice(0, 8);
  saveQuiet();
}
let listBack = '#';

/** Beranda: Hong Hong and the search, the chapter to go on with, what is due and what is often missed, the week, and the sets used last. */
function homeView() {
  listBack = '#';
  const cards = allCards();
  const due = reviewQueue(cards, { newLimit: 0 }).length;
  const fresh = Math.min(cards.filter(isNew).length, S.set.newLimit);
  const hard = hardDeck().cards.length;
  const few = S.decks.length <= 3;
  // Opened last first, then the sets with most to review, then the others.
  const sets = new Set((S.recent || []).map(deckById).filter(Boolean));
  if (sets.size < 3) S.decks.map((d) => [d, reviewQueue(d.cards, { newLimit: 0 }).length]).filter(([, n]) => n).sort((x, y) => y[1] - x[1]).forEach(([d]) => sets.add(d));
  S.decks.forEach((d) => sets.add(d));
  const fact = (href, key, n, label, more = '') => `<a class="fact ${key}" href="${href}"><span><b data-n="${key}">${n}</b>${more}<small>${label}</small></span>${icon('right')}</a>`;
  const hour = new Date().getHours();
  app.innerHTML = `<header class="top home">${behind(hour < 5 || hour > 17 ? 'taman@malam' : 'taman')}<h1 class="vh">Beranda</h1>
    <div class="bar">${helloHtml()}<a class="icon" href="#stats" aria-label="Statistik">${icon('chart')}</a><a class="icon" href="#settings" aria-label="Pengaturan">${icon('gear')}</a></div>
    <a class="searchbar" href="#search">${icon('search')}<span>Cari hanzi, pinyin, atau arti</span></a></header>
  <div class="page">
    ${pathCard()}
    ${cards.length ? `<div class="duo">${due || !fresh ? fact('#review/all', 'ulas', due, 'perlu diulas', fresh ? ` <i>+${fresh} baru</i>` : '') : fact('#review/all', 'baru', fresh, 'kata baru')}
      ${hard ? fact(`#deck/${HARD_ID}`, 'salah', hard, 'sering salah') : fact('#stats', 'kuasai', cards.filter(isMastered).length, 'dikuasai')}</div>` : ''}
    ${dayCard()}
    ${S.decks.length ? `<h2 class="sec">${few ? 'Set saya' : `Set terakhir <a href="#mine">Semua (${S.decks.length})</a>`}</h2><div class="setbox">${[...sets].slice(0, 3).map((d) => deckRow(d, { home: true })).join('')}</div>`
      : '<div class="empty"><p>Belum ada set kartu. Ambil dari Pustaka, atau buat sendiri di Set saya.</p><a class="btn" href="#library">Buka Pustaka</a></div>'}
    <h2 class="sec">Jelajahi</h2>
    <div class="xgrid"><a class="xtile" href="#library">${icon('book')}Pustaka</a><a class="xtile" href="#tb">${icon('learn')}Tata bahasa</a></div>
  </div>`;
  showUpdCard();
  showIosCard();
  fillPathCard();
  // What changed since Beranda was last on the screen: the numbers count on, and the ring of today closes further.
  const now = Object.fromEntries($$('[data-n]').map((b) => [b.dataset.n, Number(b.textContent)]));
  if (homeWas) $$('[data-n]').forEach((b) => { if (b.dataset.n in homeWas) countUp(b, homeWas[b.dataset.n]); });
  const ring = $('.days .fill'); const to = ring?.getAttribute('stroke-dasharray') || '';
  if (ring && to !== ringWas) move(ring, [{ strokeDasharray: ringWas }, { strokeDasharray: to }], 700);
  const full = Boolean($('.days .now.ok'));
  if (full && homeWas && !homeWas.full) $('.days .now').classList.add('new');
  homeWas = { ...now, full }; ringWas = to || ringWas;
}
let homeWas = null; let ringWas = '0 69.1'; // what Beranda showed last

/** "Set saya": every set, one tab per folder (HSK 1, HSK 2, …, Buatan sendiri), like Quizlet's library. */
function mineView(_, arg) {
  const groups = deckGroups();
  const tab = arg ? decodeURIComponent(arg) : '';
  const cur = groups.find(([g]) => g === tab);
  listBack = cur ? `#mine/${encodeURIComponent(tab)}` : '#mine';
  const chip = (g, n) => `<a class="chip" href="#mine${g ? `/${encodeURIComponent(g)}` : ''}" ${((g || '') === (cur ? tab : '')) ? 'aria-current="page"' : ''}>${esc(g || 'Semua')} <span class="muted">${n}</span></a>`;
  const section = ([g, ds]) => `<h2 class="sec">${esc(g)} <small class="muted">${ds.length} set</small></h2>
    <div class="decks rows">${ds.map((d) => deckRow(d, { strip: /^HSK \d$/.test(g) })).join('')}</div>`;
  app.innerHTML = `${top('Set saya', { back: '', act: 'kartu' })}
  <div class="page">
    <div class="tools levels tabs" role="navigation" aria-label="Folder">${chip('', S.decks.length)}${groups.map(([g, ds]) => chip(g, ds.length)).join('')}</div>
    ${!S.decks.length ? '<div class="empty"><p>Belum ada set. Tambahkan dari Pustaka atau buat set sendiri.</p><a class="btn primary" href="#library">Buka Pustaka</a></div>'
      : cur ? section(cur) : groups.map(section).join('')}
  </div><a class="fab" href="#new" aria-label="Buat set baru">${icon('plus')} Buat set</a>`;
}

/* ---------- kata sering salah ---------- */

function hardView(d) {
  const n = d.cards.length;
  const mode = (href, ic, title, sub) => `<a class="mode" href="${href}">${icon(ic)}<span>${title}</span><small>${sub}</small></a>`;
  const from = (c) => S.decks.find((x) => x.cards.includes(c));
  app.innerHTML = `${top(d.title, { back: '#' })}
  <div class="page">
    ${n ? `<p class="dmeta">Salah dua kali atau lebih. Kata keluar dari daftar setelah benar ${HARD_CLEAR} kali berturut-turut.</p>
    <a class="btn primary wide start" href="#learn/${HARD_ID}">${icon('learn')} Latih kata sulit<small>${n} kata</small></a>
    <h2 class="sub">Mode lain</h2>
    <div class="modes">
      ${mode(`#test/${HARD_ID}`, 'test', 'Tes', 'Soal campuran dengan nilai')}
      ${mode(`#listen/${HARD_ID}`, 'ear', 'Dengar', 'Menyimak, lalu memilih kata')}
      ${mode(`#flash/${HARD_ID}`, 'cards', 'Kartu', 'Membalik kartu')}
      ${mode(`#write/${HARD_ID}`, 'pen', 'Tulis', 'Menulis hanzi, per goresan atau bebas')}
    </div>
    <div class="sec"><h2>Daftar kata (${n})</h2><ul class="terms">${d.cards.map((c) => `<li>
      <a class="wrow" href="${wordHref(String(c.h).trim())}"><span class="h">${hz(c)}</span><span class="p">${py(c.p)}</span><div class="m">${esc(c.m)}</div>
      <div class="m hardmeta">Salah ${c.miss}× · benar berturut-turut ${c.okrun || 0} dari ${HARD_CLEAR}${from(c) ? ` · ${esc(from(c).title)}` : ''}</div></a>
      <div class="row">${sayBtn(c.h, undefined, c.p)}</div></li>`).join('')}</ul></div>`
    : `<div class="empty card">${emptyArt('senang', '好')}<p><b>Belum ada kata sering salah.</b><br>Kata yang dua kali salah dijawab dikumpulkan di sini.</p><a class="btn primary" href="#">Kembali ke beranda</a></div>`}
  </div>`;
}

/* ---------- deck ---------- */

function deckView(d) {
  if ((S.recent || [])[0] !== d.id) markRecent(d);
  const n = d.cards.length;
  const m = d.cards.filter(isMastered).length;
  const learning = d.cards.filter((c) => !isMastered(c) && (c.lv > 0 || c.reps > 0)).length;
  const due = reviewQueue(d.cards, { newLimit: S.set.newLimit }).length;
  const starred = () => {
    const stars = d.cards.filter((c) => c.star).length;
    return stars ? `<label class="switch" style="margin-top:8px"><input type="checkbox" id="only-star" ${d.onlyStar ? 'checked' : ''}> Pelajari kartu berbintang saja (${stars})</label>` : '';
  };
  const mode = (href, ic, title, sub) => `<a class="mode" href="${href}">${icon(ic)}<span>${title}</span><small>${sub}</small></a>`;
  app.innerHTML = `${setTop(d, '', { back: listBack, actions: `<a class="icon" href="#edit/${esc(d.id)}" aria-label="Ubah set">${icon('edit')}</a>` })}
  <div class="page">
    <p class="dmeta">${n} kartu${d.desc ? ` · ${esc(d.desc)}` : ''}</p>
    ${n ? `<div class="preview" id="preview" aria-label="Pratinjau kartu">${d.cards.slice(0, 60).map((c) => `<button type="button" class="pcard" data-pid="${esc(c.id)}" aria-label="Balik kartu ${esc(c.h)}"><span class="pf"><span class="hzb${c.h.length > 14 ? ' xs' : c.h.length > 5 ? ' sm' : ''}">${hz(c)}</span><span class="pyb">${py(c.p)}</span></span><span class="pb">${cardImg(c)}<span class="mb${c.m.length > 60 ? ' sm' : ''}">${esc(c.m)}</span></span></button>`).join('')}</div>
    <p class="pnote">Ketuk untuk membalik · <a href="#flash/${esc(d.id)}">layar penuh</a></p>
    ${(() => {
      const left = n - m;
      if (left) return `<a class="btn primary wide start" href="#learn/${d.id}">${icon('learn')} ${m + learning ? 'Lanjutkan belajar' : 'Mulai belajar'}<small>${left} kata belum dikuasai</small></a>`;
      return due ? `<a class="btn primary wide start" href="#review/${d.id}">${icon('review')} Ulas sekarang<small>${due} kartu siap diulas</small></a>` : '';
    })()}
    <h2 class="sub">Mode belajar</h2>
    <div class="modes">
      ${mode(`#flash/${d.id}`, 'cards', 'Kartu', 'Membalik dan memilah kartu')}
      ${mode(`#learn/${d.id}`, 'learn', 'Belajar', 'Pilihan ganda, lalu menulis')}
      ${mode(`#review/${d.id}`, 'review', 'Ulasan', due ? `${due} siap diulas` : 'Selesai untuk hari ini')}
      ${mode(`#test/${d.id}`, 'test', 'Tes', 'Soal campuran dengan nilai')}
      ${mode(`#match/${d.id}`, 'match', 'Cocokkan', d.best ? `Rekor ${(d.best / 1000).toFixed(1)} detik` : 'Adu kecepatan')}
      ${mode(`#listen/${d.id}`, 'ear', 'Dengar', 'Menyimak, lalu memilih kata')}
      ${mode(`#tones/${d.id}`, 'tone', 'Nada', 'Memilih nada yang tepat')}
      ${mode(`#write/${d.id}`, 'pen', 'Tulis', 'Menulis hanzi, per goresan atau bebas')}
    </div>
    ${levelIn(d.src) ? `<a class="folder pathrow" href="#bab/${levelIn(d.src)}"><span class="fmark">${icon('path')}</span><span><b>Belajar per bab</b><small>Dialog, kata baru, tata bahasa, dan tes</small></span>${icon('right')}</a>` : ''}
    <div id="starred">${starred()}</div>
    <div class="sec"><div class="stats3">
      <div><b>${m}</b><span>dikuasai</span></div><div><b>${learning}</b><span>sedang dipelajari</span></div><div><b>${n - m - learning}</b><span>belum dipelajari</span></div>
    </div></div>
    <div class="sec"><h2>Kartu dalam set ini (${n})</h2>
    <p class="legend"><a href="#settings">Warna nada</a>: <span class="t1">1</span> <span class="t2">2</span> <span class="t3">3</span> <span class="t4">4</span> <span class="t5">netral</span></p><ul class="terms">${d.cards.map((c) => `<li data-id="${esc(c.id)}">
      <a class="wrow" href="${wordHref(String(c.h).trim())}">${cardImg(c, 'cimg sm')}<span class="h">${hz(c)}</span><span class="p">${py(c.p)}</span><div class="m">${esc(c.m)}</div></a>
      <div class="row">${sayBtn(c.h, undefined, c.p)}<button type="button" class="icon plain star" data-star aria-pressed="${c.star}" aria-label="Bintangi">${icon('star', c.star)}</button></div></li>`).join('')}</ul></div>
    <div class="sec row">
      <button type="button" class="btn" id="copy">Salin sebagai teks</button>
      <button type="button" class="btn" id="reset">Atur ulang kemajuan</button>
      <button type="button" class="btn ghost" id="del" style="color:var(--bad)">Hapus set</button>
    </div>` : `<div class="empty">${emptyArt('tidur', '空')}<p>Set ini masih kosong.</p><a class="btn primary" href="#edit/${esc(d.id)}">Tambahkan kartu</a></div>`}
  </div>`;
  $('#preview')?.addEventListener('click', (e) => {
    const b = e.target.closest('.pcard');
    if (!b) return;
    b.classList.toggle('flip');
    if (!b.classList.contains('flip')) { const c = d.cards.find((x) => x.id === b.dataset.pid); if (c) say(c.h, c.p); }
  });
  $('#starred')?.addEventListener('change', (e) => { d.onlyStar = e.target.checked; save(); });
  $$('[data-star]').forEach((b) => b.addEventListener('click', () => {
    const c = d.cards.find((x) => x.id === b.closest('li').dataset.id);
    c.star = !c.star;
    d.starter = false;
    save();
    b.setAttribute('aria-pressed', c.star); b.innerHTML = icon('star', c.star); pop(b.firstElementChild, 0, 1.25);
    $('#starred').innerHTML = starred();
  }));
  $('#copy')?.addEventListener('click', () => copy(exportText(d), 'Teks berhasil disalin. Tempelkan ke set lain, Quizlet, atau Knowt.'));
  $('#reset')?.addEventListener('click', async () => {
    if (!(await ask(`Atur ulang seluruh kemajuan pada set "${d.title}"? Kartu di dalamnya tidak akan dihapus.`, 'Atur ulang'))) return;
    d.cards.forEach((c) => Object.assign(c, { lv: 0, reps: 0, ivl: 0, ease: 2.5, due: 0, lapses: 0 }, c.miss || c.okrun ? { miss: 0, okrun: 0 } : {}));
    d.best = 0;
    save();
    deckView(d);
  });
  $('#del')?.addEventListener('click', async () => {
    if (!(await ask(`Hapus set "${d.title}" beserta ${n} kartu di dalamnya?`))) return;
    S.decks = S.decks.filter((x) => x !== d);
    bury(S.tomb, d);
    if (d.src && !S.removed.includes(d.src)) S.removed.push(d.src);
    save();
    wordsChanged();
    location.replace('#');
  });
}

async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch (e) {
    const t = document.createElement('textarea');
    t.value = text; document.body.append(t); t.select();
    const ok = document.execCommand?.('copy'); t.remove();
    toast(ok ? done : 'Teks tidak dapat disalin di perangkat ini.');
  }
}

/* ---------- editor ---------- */

function editView(d) {
  const isNewDeck = !d;
  const TEXT = ['h', 'p', 'm', 'ex'];
  const textOf = (c) => Object.fromEntries(TEXT.map((f) => [f, c[f] || '']));
  const rows = d ? d.cards.map((c) => ({ ...c })) : [makeCard(), makeCard(), makeCard()];
  // What the form opened with. A sync may change the set meanwhile, and only what is changed here is saved.
  let was = { title: d?.title || '', desc: d?.desc || '', cards: Object.fromEntries(rows.map((r) => [r.id, textOf(r)])) };
  const row = (c, i) => `<div class="erow" data-id="${esc(c.id)}">
    <input type="text" class="hz-in" aria-label="Hanzi kartu ${i + 1}" placeholder="汉字" value="${esc(c.h)}" data-f="h" lang="zh">
    <input type="text" aria-label="Pinyin kartu ${i + 1}" placeholder="pinyin (ni3 hao3)" value="${esc(c.p)}" data-f="p" autocapitalize="off" spellcheck="false">
    <input type="text" class="m-in" aria-label="Arti kartu ${i + 1}" placeholder="arti" value="${esc(c.m)}" data-f="m">
    <button type="button" class="icon plain" data-del aria-label="Hapus kartu ${i + 1}">${icon('x')}</button>
    <input type="text" class="ex-in" aria-label="Contoh kalimat kartu ${i + 1}" placeholder="contoh kalimat (opsional)" value="${esc(c.ex)}" data-f="ex">
  </div>`;
  app.innerHTML = `${top(isNewDeck ? 'Set baru' : 'Ubah set', { back: isNewDeck ? '#' : `#deck/${d.id}`, act: isNewDeck ? 'buat' : '', actions: '<button type="button" class="btn primary" id="save">Simpan</button>' })}
  <div class="page" style="display:flex;flex-direction:column;gap:14px">
    <div class="field"><label for="title">Judul</label><input type="text" id="title" value="${esc(d?.title || '')}" placeholder="mis. HSK 2: kata kerja"></div>
    <div class="field"><label for="desc">Keterangan</label><input type="text" id="desc" value="${esc(d?.desc || '')}" placeholder="opsional"></div>
    <details ${isNewDeck ? 'open' : ''}><summary>Impor dari teks (Quizlet, Knowt, Excel)</summary>
      <p class="help">Satu kartu per baris: <code>hanzi | pinyin | arti</code> (Tab juga boleh). Nada boleh angka: <code>ni3 hao3</code>.</p>
      <textarea id="bulk" placeholder="你好 | ni3 hao3 | halo&#10;谢谢 | xie4xie | terima kasih" lang="zh"></textarea>
      <button type="button" class="btn" id="add-bulk" style="margin-top:8px">Tambahkan ke daftar</button>
    </details>
    <div><div class="row" style="justify-content:space-between"><h2 style="font-size:18px">Kartu</h2><span class="muted" id="cnt"></span></div>
      <div id="rows"></div>
      <button type="button" class="btn wide" id="add" style="margin-top:10px">${icon('plus')} Tambahkan kartu</button></div>
  </div>`;
  const box = $('#rows');
  const draw = () => {
    box.innerHTML = rows.map(row).join('');
    $('#cnt').textContent = `${rows.filter((r) => r.h.trim()).length} kartu`;
  };
  const draft = guardForm(() => ({
    title: $('#title').value, desc: $('#desc').value, bulk: $('#bulk').value,
    rows: rows.filter((r) => TEXT.some((f) => r[f])).map((r) => ({ id: r.id, ...textOf(r) })), was,
  }));
  if (draft) {
    was = draft.was;
    for (const f of ['title', 'desc', 'bulk']) $(`#${f}`).value = draft[f];
    const old = new Map(rows.map((r) => [r.id, r]));
    rows.splice(0, rows.length, ...draft.rows.map((r) => ({ ...(old.get(r.id) || makeCard()), ...r })));
    toast('Draf yang belum disimpan dibuka kembali.');
  }
  draw();
  box.addEventListener('input', (e) => {
    const f = e.target.dataset.f;
    if (!f) return;
    rows.find((r) => r.id === e.target.closest('.erow').dataset.id)[f] = e.target.value;
    $('#cnt').textContent = `${rows.filter((r) => r.h.trim()).length} kartu`;
  });
  box.addEventListener('focusout', (e) => {
    if (e.target.dataset.f !== 'p') return;
    const v = numToMark(e.target.value);
    if (v !== e.target.value) { e.target.value = v; rows.find((r) => r.id === e.target.closest('.erow').dataset.id).p = v; }
  });
  box.addEventListener('click', (e) => {
    if (!e.target.closest('[data-del]')) return;
    const id = e.target.closest('.erow').dataset.id;
    rows.splice(rows.findIndex((r) => r.id === id), 1);
    draw();
  });
  $('#add').addEventListener('click', () => { rows.push(makeCard()); draw(); $$('.erow:last-child input')[0].focus(); });
  $('#add-bulk').addEventListener('click', () => {
    const { cards, skipped } = parseImport($('#bulk').value);
    if (!cards.length) { toast('Tidak ada baris yang dapat dibaca. Pisahkan kolom dengan Tab atau |.'); return; }
    for (let i = rows.length - 1; i >= 0; i--) if (!rows[i].h.trim() && !rows[i].m.trim()) rows.splice(i, 1);
    rows.push(...cards);
    $('#bulk').value = '';
    draw();
    toast(`${cards.length} kartu ditambahkan${skipped.length ? `, ${skipped.length} baris dilewati` : ''}.`);
  });
  $('#save').addEventListener('click', () => {
    const title = $('#title').value.trim();
    const keep = rows.filter((r) => r.h.trim());
    const missing = keep.filter((r) => !r.m.trim()).length;
    if (!title) { toast('Isi judul set terlebih dahulu.'); $('#title').focus(); return; }
    if (!keep.length) { toast('Tambahkan minimal satu kartu yang berisi hanzi.'); return; }
    if (missing) { toast(`${missing} kartu belum memiliki arti.`); return; }
    const desc = $('#desc').value.trim();
    const now = Date.now();
    // Only the text comes from the form. A sync may have brought progress, texts or cards while it was open.
    const live = new Map((d?.cards || []).map((c) => [c.id, c]));
    const cards = keep.map((r) => {
      const text = { h: r.h.trim(), p: numToMark(r.p.trim()), m: r.m.trim(), ex: (r.ex || '').trim() };
      const c = live.get(r.id) || r;
      if (c !== r && was.cards[r.id]) for (const f of TEXT) if (text[f] === was.cards[r.id][f]) text[f] = c[f] || '';
      // A library card changed by hand keeps that text when its set file is updated.
      if (c.src && TEXT.some((f) => text[f] !== (c[f] || ''))) c.tt = now;
      return Object.assign(c, text);
    });
    let target = d;
    if (target) {
      const head = { title: title === was.title ? target.title : title, desc: desc === was.desc ? target.desc || '' : desc };
      if (target.src && (head.title !== target.title || head.desc !== (target.desc || ''))) target.tt = now;
      Object.assign(target, head, { cards: [...cards, ...target.cards.filter((c) => !was.cards[c.id])], starter: false });
    } else target = makeDeck(title, cards, { desc });
    if (!S.decks.includes(target)) S.decks.unshift(target); // new, or deleted on another device meanwhile
    save();
    formSaved();
    wordsChanged();
    toast('Tersimpan.');
    location.replace(`#deck/${target.id}`);
  });
}

/* ---------- flashcards ---------- */

/** A card's picture (built-in sets such as Permesinan): shown with the meaning, never with the hanzi alone. */
const IMG_PATH = /^img\/[\w/\u4e00-\u9fff-]+\.svg$/u;
// Drawn as a mask in the text colour, so it follows the light and dark themes.
const cardImg = (c, cls = 'cimg') => (c.img && IMG_PATH.test(c.img) ? `<span class="${cls}" aria-hidden="true" style="--img:url('${encodeURI(c.img)}')"></span>` : '');

function flashView(d) {
  const st = { order: pool(d), i: 0, flip: false, known: new Set(), still: new Set(), shuffled: false, undo: [] };
  const frontIsHanzi = () => S.set.front === 'h';
  // "Lacak kemajuan" (as in Quizlet): on = sort each card into Tahu / Masih belajar; off = just browse.
  const tracking = () => S.set.track !== false;
  const front = (c) => (frontIsHanzi() ? `${grid(c)}${S.set.showPy ? `<div class="pyb">${py(c.p)}</div>` : ''}` : `${cardImg(c)}<div class="bigm">${esc(c.m)}</div>`);
  /** Draws the card on top, the next one under it, and Hong Hong looking over the edge in `mood`. */
  const draw = (mood = 'diam') => {
    const n = st.order.length;
    if (st.i >= n) return done();
    const c = st.order[st.i]; const nx = st.order[st.i + 1];
    const back = frontIsHanzi()
      ? `${cardImg(c)}<div class="hzs">${hz(c)}</div><div class="pyb">${py(c.p)}</div><div class="mb">${esc(c.m)}</div>${exOf(c)}`
      : `${grid(c)}<div class="pyb">${py(c.p)}</div>${exOf(c)}`;
    const star = `<button type="button" class="icon plain star cstar" data-cstar aria-pressed="${Boolean(c.star)}" aria-label="Bintangi kartu (S)">${icon('star', c.star)}</button>`;
    $('#stage').innerHTML = `<div class="count"><span>${st.i + 1} / ${n}</span>${tracking() ? `<span class="row"><span class="tally no" id="c-no">${st.still.size} masih dipelajari</span> · <span class="tally yes" id="c-yes">${st.known.size} sudah tahu</span></span>` : ''}</div>
      <div class="progress"><i style="width:${(st.i / n) * 100}%"></i></div>
      <button type="button" class="vh-focus" id="flipb">Balik kartu (Spasi)</button>
      <div class="deck${mascotOn() ? ' with' : ''}">${hongOr(mood, 'peep')}
      <div class="card-wrap" id="wrap"><div class="card ${st.flip ? 'flip' : ''}" id="card">
        <div class="face front"${st.flip ? ' inert' : ''}>${star}${sayBtn(c.h, 'icon plain say', c.p)}${front(c)}<span class="hint">Ketuk untuk membalik kartu</span></div>
        <div class="face back"${st.flip ? '' : ' inert'}>${star}${sayBtn(c.h, 'icon plain say', c.p)}${back}</div></div></div>
      ${nx ? `<div class="under" aria-hidden="true"><div class="face"><span class="icon plain star cstar">${icon('star', nx.star)}</span><span class="icon plain say">${icon('sound')}</span>${front(nx)}</div></div>` : ''}</div>
      ${tracking() ? `<div class="sort"><button type="button" class="btn no" id="no">Masih dipelajari</button>
        <div class="nav"><button type="button" class="icon plain" id="undo" aria-label="Batalkan (Ctrl+Z)" ${st.undo.length ? '' : 'disabled'}>${icon('undo')}</button></div>
        <button type="button" class="btn yes" id="yes">Sudah tahu</button></div>`
      : `<div class="sort browse"><button type="button" class="btn" id="prev" aria-label="Kartu sebelumnya" ${st.i ? '' : 'disabled'}>${icon('left')} Sebelumnya</button>
        <button type="button" class="btn" id="next" aria-label="Kartu berikutnya">Berikutnya ${icon('right')}</button></div>`}`;
    preloadSay(c.h, c.p);
    if (nx) preloadSay(nx.h, nx.p);
    readyCards(c, nx);
    $('#card').addEventListener('click', flip);
    $('#flipb').addEventListener('click', flip);
    $$('[data-cstar]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); toggleStar(); }));
    $('#no')?.addEventListener('click', () => mark(false));
    $('#yes')?.addEventListener('click', () => mark(true));
    $('#undo')?.addEventListener('click', undo);
    $('#prev')?.addEventListener('click', () => go(-1));
    $('#next')?.addEventListener('click', () => go(1));
    swipe($('#wrap'), {
      drag: (dx) => { if (tracking()) stamp($('#wrap'), dx > 0, Math.min(1, Math.max(0, Math.abs(dx) - 20) / 64)); },
      go: (right, ms) => (tracking() ? mark(right, ms) : go(right ? -1 : 1, ms, $('#wrap').style.transform)),
    });
    clearTimeout(calmDown);
    if (mood !== 'diam') calmDown = setTimeout(() => setMood($('.peep .hong'), 'diam'), 1100);
    // Suara otomatis: read the hanzi as soon as it is on screen.
    if (S.set.autoSay && frontIsHanzi() && !st.flip) say(c.h, c.p);
  };
  let calmDown = 0;
  /** "Sudah tahu" or "Masih dipelajari" across the card, as clear as `much` (0–1). */
  const stamp = (wrap, ok, much) => {
    let s = wrap.querySelector('.stamp');
    if (!s) { wrap.insertAdjacentHTML('beforeend', '<div class="stamp" aria-hidden="true"></div>'); s = wrap.lastElementChild; }
    s.className = `stamp ${ok ? 'yes' : 'no'}`;
    s.textContent = ok ? '✓ Sudah tahu' : '↺ Masih dipelajari';
    s.style.opacity = much;
  };
  /** The card on top flies off to the side while the next one is drawn already: it is taken out of the page for that. */
  const throwOff = (right, ms = 240) => {
    const wrap = $('#wrap');
    if (!wrap || calm()) return;
    const from = wrap.style.transform || 'none'; const at = wrap.parentElement.getBoundingClientRect(); const wide = innerWidth; // measured first: after a change it costs a layout
    wrap.removeAttribute('id'); $$('[id]', wrap).forEach((el) => el.removeAttribute('id'));
    if (tracking()) { stamp(wrap, right, 1); wrap.classList.add(right ? 'sw-r' : 'sw-l'); }
    wrap.classList.add('gone', right ? 'out-r' : 'out-l'); wrap.setAttribute('aria-hidden', 'true'); wrap.inert = true;
    wrap.style.cssText = `left:${at.left}px;top:${at.top}px;width:${at.width}px;height:${at.height}px`;
    document.body.append(wrap);
    move(wrap, [{ transform: from }, { transform: pose((right ? 1 : -1) * (wide / 2 + at.width * 0.62)) }], ms, { easing: 'cubic-bezier(.35, .1, .75, .75)', fill: 'both' }).then(() => wrap.remove());
  };
  const LOW = 'translateY(9px) scale(.955)'; // how the next card lies under the one on top (.under in style.css)
  const rise = () => move($('#wrap'), [{ transform: LOW }, { transform: 'none' }], 240, { easing: SPRING });
  const comeBack = (right) => move($('#wrap'), [{ transform: pose((right ? 1 : -1) * innerWidth) }, { transform: 'none' }], 260);
  const flip = (e) => {
    if (e?.target.closest('[data-say]')) return; // to hear it is not to turn it
    st.flip = !st.flip;
    $('#card').classList.toggle('flip', st.flip);
    $('#card .front').inert = st.flip; $('#card .back').inert = !st.flip;
    if (S.set.autoSay && st.flip && !frontIsHanzi()) say(st.order[st.i].h, st.order[st.i].p);
  };
  /** Only looking: the next card, or the one before. False when there is none. `ms`: thrown that fast; `from`: let go there. */
  const go = (step, ms, from = LOW) => {
    const to = st.i + step;
    if (to < 0 || to > st.order.length) return false;
    if (step > 0) throwOff(false, ms);
    st.i = to; st.flip = false; draw();
    if (step > 0) rise(); else { comeBack(false); move($('.under'), [{ transform: from }, { transform: LOW }], 220); }
    return true;
  };
  const toggleStar = () => {
    const c = st.order[st.i];
    if (!c) return;
    c.star = !c.star; d.starter = false; save();
    $$('[data-cstar]').forEach((b) => { b.setAttribute('aria-pressed', c.star); b.innerHTML = icon('star', c.star); });
    toast(c.star ? 'Kartu diberi bintang.' : 'Bintang dihapus.');
  };
  // A marked card flies off to its side with a stamp and the tally it went to pulses, so the choice is
  // visible (also for keyboard and button presses, not only swipes). The next card can be marked at once.
  const mark = (ok, ms) => {
    const c = st.order[st.i];
    if (!c) return false;
    st.undo.push({ i: st.i, id: c.id, ok, was: st.known.has(c.id) ? 'k' : st.still.has(c.id) ? 's' : '' });
    (ok ? st.known : st.still).add(c.id);
    (ok ? st.still : st.known).delete(c.id);
    studied(ok ? 1 : 0, 1); save();
    throwOff(ok, ms);
    st.i++; st.flip = false; draw(ok ? 'senang' : 'salah');
    rise();
    $(ok ? '#c-yes' : '#c-no')?.classList.add('bump');
    $(ok ? '#yes' : '#no')?.classList.add('hit');
    return true;
  };
  const undo = () => {
    const u = st.undo.pop();
    if (!u) return;
    st.known.delete(u.id); st.still.delete(u.id);
    if (u.was === 'k') st.known.add(u.id); else if (u.was === 's') st.still.add(u.id);
    studied(u.ok ? -1 : 0, -1); save(); // not an answer of today after all
    st.i = u.i; st.flip = false; draw();
    comeBack(u.ok);
  };
  const done = () => {
    const still = st.order.filter((c) => st.still.has(c.id));
    $('#stage').innerHTML = tracking() ? `${scoreHtml(st.known.size, 'Putaran selesai', `${st.known.size} kartu sudah Anda ketahui, ${still.length} kartu masih perlu dipelajari.`, (st.known.size / (st.order.length || 1)) * 100)}
      <div class="row">${still.length ? '<button type="button" class="btn primary" id="again-still">Ulangi kartu yang belum dikuasai</button>' : ''}
      <button type="button" class="btn" id="again-all">Mulai dari awal</button>${st.undo.length ? `<button type="button" class="btn ghost" id="undo2">${icon('undo')} Batalkan</button>` : ''}<a class="btn" href="#learn/${esc(d.id)}">Lanjutkan ke mode Belajar</a></div>`
      : `${scoreHtml(st.order.length, 'Semua kartu sudah dilihat', 'Aktifkan “Lacak kemajuan” untuk memilah kartu yang sudah dan belum Anda ketahui.', 60)}
      <div class="row"><button type="button" class="btn primary" id="again-all">Mulai dari awal</button><button type="button" class="btn" id="back1">${icon('left')} Kartu terakhir</button></div>`;
    $('#again-still')?.addEventListener('click', () => { Object.assign(st, { order: shuffle(still), i: 0, flip: false, known: new Set(), still: new Set(), undo: [] }); draw(); });
    $('#again-all').addEventListener('click', () => { Object.assign(st, { order: st.shuffled ? shuffle(pool(d)) : pool(d), i: 0, flip: false, known: new Set(), still: new Set(), undo: [] }); draw(); });
    $('#undo2')?.addEventListener('click', undo);
    $('#back1')?.addEventListener('click', () => go(-1));
  };
  app.innerHTML = `${setTop(d, 'Kartu', { actions: `<button type="button" class="icon kbd-only" id="keys" aria-label="Pintasan papan ketik">${icon('keyboard')}</button>` })}<div class="page study cards">
    <div class="tools"><button type="button" class="chip" id="track" aria-pressed="${tracking()}">Lacak kemajuan</button>
      <button type="button" class="chip" id="shuf" aria-pressed="false">${icon('shuffle')} Acak</button>
      <button type="button" class="chip" id="front">${icon('swap')}<span>Sisi depan: ${frontIsHanzi() ? 'hanzi' : 'arti'}</span></button>
      <button type="button" class="chip" id="showpy" aria-pressed="${S.set.showPy}">Pinyin di sisi depan</button>
      <button type="button" class="chip" id="autosay" aria-pressed="${S.set.autoSay}">${icon('sound')} Suara otomatis</button></div>
    <div class="study" id="stage"></div></div>`;
  underHead($('.page.cards'));
  $('#track').addEventListener('click', (e) => {
    S.set.track = !tracking(); save();
    e.currentTarget.setAttribute('aria-pressed', tracking());
    toast(tracking() ? 'Lacak kemajuan aktif: ← masih dipelajari, → sudah tahu.' : 'Lacak kemajuan nonaktif: ← dan → berpindah kartu.');
    st.flip = false; draw();
  });
  $('#shuf').addEventListener('click', (e) => {
    st.shuffled = !st.shuffled;
    e.currentTarget.setAttribute('aria-pressed', st.shuffled);
    const rest = st.order.slice(st.i);
    st.order = [...st.order.slice(0, st.i), ...(st.shuffled ? shuffle(rest) : pool(d).filter((c) => rest.includes(c)))];
    st.flip = false; draw();
  });
  $('#front').addEventListener('click', (e) => { S.set.front = frontIsHanzi() ? 'm' : 'h'; save(); e.currentTarget.querySelector('span').textContent = `Sisi depan: ${frontIsHanzi() ? 'hanzi' : 'arti'}`; st.flip = false; draw(); });
  $('#showpy').addEventListener('click', (e) => { S.set.showPy = !S.set.showPy; save(); e.currentTarget.setAttribute('aria-pressed', S.set.showPy); draw(); });
  $('#autosay').addEventListener('click', (e) => {
    S.set.autoSay = !S.set.autoSay; save();
    e.currentTarget.setAttribute('aria-pressed', S.set.autoSay);
    toast(S.set.autoSay ? 'Hanzi akan dibacakan setiap kali kartu muncul.' : 'Suara otomatis nonaktif. Ketuk ikon suara untuk mendengar.');
    if (S.set.autoSay) say(st.order[st.i]?.h || '', st.order[st.i]?.p);
  });
  $('#keys').addEventListener('click', showKeys);
  // Keyboard shortcuts follow Quizlet's Flashcards: Space flips, arrows move or sort.
  const keys = (e) => {
    if (e.target.matches('input, textarea, select') || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const live = st.i < st.order.length;
    if ((k === ' ' || k === 'Enter') && e.target.closest?.('button, a') && e.target.matches(':focus-visible')) return;
    if (k === ' ' || k === 'Enter' || k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); if (live) flip(); }
    else if (k === 'ArrowRight') { e.preventDefault(); if (tracking()) { if (live) mark(true); } else go(1); }
    else if (k === 'ArrowLeft') { e.preventDefault(); if (tracking()) { if (live) mark(false); } else go(-1); }
    else if (k === '1' && live) mark(false);
    else if (k === '2' && live) mark(true);
    else if (k.toLowerCase() === 's' && live) toggleStar();
    else if (k.toLowerCase() === 'a') $('#autosay')?.click();
    else if (k.toLowerCase() === 'p' && live) say(st.order[st.i].h, st.order[st.i].p);
    else if (k === '?') showKeys();
  };
  document.addEventListener('keydown', keys);
  cleanup = () => { document.removeEventListener('keydown', keys); clearTimeout(calmDown); document.querySelectorAll('.card-wrap.gone').forEach((el) => el.remove()); };
  draw();
}

function showKeys() {
  const rows = [
    ['Spasi, ↑ atau ↓', 'Membalik kartu'],
    ['→', 'Lacak kemajuan aktif: sudah tahu. Nonaktif: kartu berikutnya'],
    ['←', 'Lacak kemajuan aktif: masih dipelajari. Nonaktif: kartu sebelumnya'],
    ['1 / 2', 'Masih dipelajari / sudah tahu'],
    ['Ctrl + Z', 'Membatalkan pilihan terakhir'],
    ['S', 'Memberi atau menghapus bintang'],
    ['P', 'Memutar pelafalan'],
    ['A', 'Mengaktifkan atau menonaktifkan suara otomatis'],
    ['?', 'Menampilkan daftar ini'],
  ];
  const dlg = document.createElement('dialog');
  dlg.className = 'keys';
  dlg.innerHTML = `<h2>Pintasan papan ketik</h2><table>${rows.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join('')}</table>
    <form method="dialog"><button class="btn primary" value="ok">Tutup</button></form>`;
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();
}

const EX_HANZI = /^([\p{Script=Han}\p{P}\s]+?)\s+(.*)$/u;
function exHtml(ex) {
  // "汉字。 Pinyin. Arti." – the hanzi part is set in the CJK face.
  const m = String(ex).match(EX_HANZI);
  if (!m || !/\p{Script=Han}/u.test(m[1])) return esc(ex);
  const [pin, ...rest] = m[2].split(/\s+[—–]\s+/);
  const words = DICT ? tapWords(m[1]) : `<span data-ex="${esc(m[1])}">${esc(zh(m[1]))}</span>`;
  return `<span class="hz">${words}</span><span class="expy">${esc(pin)}</span>${rest.length ? `<span class="exm">${esc(rest.join(' — '))}</span>` : ''}`;
}

/** The example on a card, with a button to hear it. */
function exOf(c) {
  if (!c.ex) return '';
  const said = String(c.ex).match(EX_HANZI)?.[1] || '';
  return `<div class="ex">${exHtml(c.ex)}${/\p{Script=Han}/u.test(said) ? sayBtn(said, 'icon plain', '', { rec: onCard(c) }) : ''}</div>`;
}

/* ---------- tap a word in an example sentence ---------- */

let DICT = null;
let dictReady = Promise.resolve();
let dictFile = null; // dict.json, read once
/** The readings of a word that can be tapped, [[pinyin, meaning]]: from the sets, else a name or an everyday word outside them. */
const rowsOf = (w) => DICT?.get(w) || EXTRA.get(w) || [];
const cutWords = (text) => segment(text, (w) => Boolean(DICT?.has(w)) || EXTRA.has(w), DICT?.maxLen || 6);
/** A sentence of which every known word can be tapped. */
const tapWords = (text) => cutWords(text).map((x) => {
  const shown = esc(DICT?.has(x.text) || !x.word ? zh(x.text) : zh(x.text, rowsOf(x.text)[0][0]));
  return x.word ? `<button type="button" class="w" data-w="${esc(x.text)}">${shown}</button>` : /\p{Script=Han}/u.test(x.text) ? `<span class="u" data-z="${esc(x.text)}">${shown}</span>` : shown;
}).join('');
/** After words were added, changed or removed in the sets: Cari and the word pages know them at once. */
const wordsChanged = () => { dictReady = loadDict(); };
let dictRun = 0;
/**
 * The same after sets of the library were added while a lesson opens: in quiet moments, a little at a time. The lesson
 * does not wait for it, because the words of the library are in dict.json and known already.
 */
function wordsAdded() {
  if (!dictFile) { wordsChanged(); return; }
  const run = ++dictRun;
  idleRun(readDict(), 60).then((read) => { if (run === dictRun) useDict(read); }).catch(() => {});
}
/** The words that the glossaries of the texts on screen added (names, words above the level): a dictionary read anew keeps them. */
const GLOSS = new Map();
const glossary = (gl) => Object.entries(gl || {}).forEach(([h, [p, m]]) => {
  GLOSS.set(h, [[p, m, '']]);
  if (DICT && !DICT.has(h)) DICT.set(h, GLOSS.get(h));
});
async function loadDict() {
  dictRun += 1;
  try {
    if (!dictFile) { const r = await fetch('dict.json'); if (r.ok) dictFile = Object.entries(await r.json()); }
  } catch (e) { /* offline without cache: own sets still work */ }
  const reading = readDict();
  let r;
  do r = reading.next(); while (!r.done);
  useDict(r.value);
}
function useDict([map, words]) {
  GLOSS.forEach((row, h) => { if (!map.has(h)) map.set(h, row); });
  WORDS = words;
  DICT = map;
}
/** Reads the words of dict.json and of the sets, stopping now and then (see idleRun). */
function* readDict() {
  const map = new Map();
  const words = [];
  map.maxLen = 1;
  const add = (h, p, m) => {
    if (!h || !/\p{Script=Han}/u.test(h)) return;
    // One line per reading: the same word from two sets (xuéshēng / xuésheng) merges its meanings,
    // but readings with different tones stay apart (只 zhī "ekor" and 只 zhǐ "hanya").
    // 不 and 一 are written with their changed tone in some sets and not in others: any tone matches.
    const key = sylKeys(p).map((k, i) => ('不一'.includes([...h][i]) ? `${k.slice(0, -1)}5` : k));
    const list = map.get(h) || [];
    const row = list.find((x) => sameReading(x[2], key));
    if (!row) list.push([p, m, key]);
    else {
      row[1] = [...new Set([...splitMeaning(row[1]), ...splitMeaning(m)])].join(', ');
    }
    map.set(h, list);
    if (h.length > map.maxLen) map.maxLen = Math.max(map.maxLen, [...h].length);
  };
  let n = 0;
  for (const [h, list] of dictFile || []) {
    for (const [p, m, deck] of list) { add(h, p, m); words.push({ h, p, m, deck }); }
    if (++n % 25 === 0) yield;
  }
  for (const d of [...S.decks]) {
    for (const c of [...d.cards]) {
      const h = String(c.h).trim();
      add(h, c.p, c.m);
      if (h) words.push({ id: c.id, h, p: c.p, m: c.m, ex: c.ex, deck: d.src || d.id, own: !d.src, dict: !!d.dict });
      if (++n % 25 === 0) yield;
    }
  }
  return [map, words];
}

let popAt = 0; // where the page stood when the box opened
function closeWord() { document.getElementById('wpop')?.remove(); $$('.w.on').forEach((b) => b.classList.remove('on')); }
function showWord(btn) {
  const same = btn.classList.contains('on');
  closeWord();
  if (same) return;
  const w = btn.dataset.w;
  const list = rowsOf(w);
  btn.classList.add('on');
  const pop = document.createElement('div');
  pop.id = 'wpop';
  pop.className = 'wpop';
  pop.setAttribute('role', 'dialog');
  // The reading: from the text (bacaan words carry it), or the only one the dictionary has.
  const known = btn.dataset.p || (list.length === 1 ? list[0][0] : '');
  pop.innerHTML = `<div class="wh hz">${hz({ h: w, p: known || list[0]?.[0] || '' })}</div>${list.map(([p, m]) => `<div class="wl">${sayBtn(w, 'icon plain', p)}<div><b>${py(p)}</b><div>${esc(m)}</div></div></div>`).join('')}<a class="wmore" href="${wordHref(w)}">Lihat detail kata</a>`;
  document.body.append(pop);
  popAt = scrollY;
  const r = btn.getBoundingClientRect();
  const pw = pop.offsetWidth; const ph = pop.offsetHeight;
  const left = Math.max(8, Math.min(innerWidth - pw - 8, r.left + r.width / 2 - pw / 2));
  const below = r.bottom + 8 + ph < innerHeight;
  pop.style.left = `${left}px`;
  pop.style.top = `${below ? r.bottom + 8 : Math.max(8, r.top - ph - 8)}px`;
  // A word with two readings (只 zhī / zhǐ) is not guessed: each reading has its own button.
  if (known) say(w, known); else if (!list.length) speak(w);
}
// Capture phase: a tap on a word must not also flip the card underneath.
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.w');
  if (b && app.contains(b)) { e.preventDefault(); e.stopPropagation(); showWord(b); return; }
  if (!e.target.closest?.('#wpop')) closeWord();
}, true);
addEventListener('hashchange', closeWord);
// Only when the page really moved: the event of a scroll that ended before the tap can come after it.
addEventListener('scroll', () => { if (Math.abs(scrollY - popAt) > 8) closeWord(); }, { passive: true });
addEventListener('resize', closeWord);

/** A card `x` px to the side, leaning that way. */
const pose = (x) => `translateX(${x}px) rotate(${Math.max(-14, Math.min(14, x / 26))}deg)`;
/**
 * The card `el` follows the finger; `drag(x)` hears how far it is. Let go far enough out or fast enough it is thrown:
 * `go(right, ms)`, which says false when there is nowhere to go. Then, and otherwise, it springs back. A short tap is
 * left to the click handler.
 */
function swipe(el, { drag, go }) {
  let x0 = null; let x = 0; let held = false; let far = 0; let trail = [];
  el.addEventListener('pointerdown', (e) => { if (!e.isPrimary || e.button) return; x0 = e.clientX; x = 0; held = false; far = 0; trail = [[e.timeStamp, x0]]; });
  el.addEventListener('pointermove', (e) => {
    if (x0 === null || !e.isPrimary) return;
    const d = e.clientX - x0;
    if (!held) {
      if (Math.abs(d) < 5) return;
      held = true; x0 += Math.sign(d) * Math.min(16, Math.abs(d)); // starts from where it lies, without a jump
      if (el.getAnimations) el.getAnimations().forEach((a) => a.cancel());
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is gone already */ }
    }
    trail.push([e.timeStamp, e.clientX]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
    x = e.clientX - x0; far = Math.max(far, Math.abs(x));
    el.style.transform = pose(x); drag(x);
  });
  const end = (e) => {
    if (x0 === null || !e.isPrimary) return;
    x0 = null;
    if (!held) return;
    const speed = (e.clientX - trail[0][1]) / Math.max(1, e.timeStamp - trail[0][0]); // px per ms
    const out = Math.abs(x) > 76 || (Math.abs(x) > 16 && Math.abs(speed) > 0.45 && Math.sign(speed) === Math.sign(x));
    if (e.type === 'pointerup' && out && go(x > 0, Math.max(150, Math.min(240, 340 / Math.max(1, Math.abs(speed)))))) return;
    const at = el.style.transform;
    el.style.transform = ''; drag(0);
    move(el, [{ transform: at }, { transform: 'none' }], 320, { easing: SPRING });
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('click', (e) => { if (far > 6) { e.stopPropagation(); far = 0; } }, true);
}

/* ---------- learn (multiple choice, then write) ---------- */

function pinyinPad() {
  return `<div class="pinyin-keys" aria-label="Huruf bernada">${['1', '2', '3', '4', 'ü'].map((k) => `<button type="button" data-key="${k}">${k === 'ü' ? 'ü' : `${k}<sup>${['ˉ', 'ˊ', 'ˇ', 'ˋ'][k - 1]}</sup>`}</button>`).join('')}</div>`;
}
function bindPad(input) {
  $$('[data-key]').forEach((b) => b.addEventListener('click', () => {
    input.value += b.dataset.key;
    input.focus();
  }));
}

function learnView(d) {
  const cards = pool(d);
  let round = []; let i = 0; let answered = false;
  const counts = () => {
    const m = cards.filter((c) => c.lv >= 2).length;
    const l = cards.filter((c) => c.lv === 1).length;
    return { m, l, n: cards.length - m - l };
  };
  const head = () => {
    const k = counts();
    return `<div class="progress"><i style="width:${(k.m / cards.length) * 100}%;background:var(--ok)"></i></div>
      <div class="lvl"><span><b>${k.n}</b> belum</span>·<span><b>${k.l}</b> dikenali</span>·<span><b>${k.m}</b> dikuasai</span></div>`;
  };
  const next = () => {
    if (i >= round.length) return newRound();
    const c = round[i];
    answered = false;
    if (cards.length < 2) c.lv = Math.max(c.lv, 1);
    if (c.lv === 0) mc(c); else written(c);
  };
  const newRound = (first = false) => {
    const left = cards.filter((c) => c.lv < 2);
    if (!left.length) return finished();
    if (!first && round.length) {
      $('#stage').innerHTML = `${head()}<div class="q"><h2>Ronde selesai</h2><ul class="terms">${round.map((c) => `<li><div><span class="h">${hz(c)}</span><span class="p">${py(c.p)}</span><div class="m">${esc(c.m)}</div></div><span class="${c.lv >= 2 ? 't3' : c.lv ? 't2' : 't1'}" style="font-weight:700;font-size:14px">${c.lv >= 2 ? 'Dikuasai' : c.lv ? 'Dikenali' : 'Ulangi'}</span></li>`).join('')}</ul>
        <button type="button" class="btn primary" id="go">Lanjut</button></div>`;
      round = [];
      $('#go').addEventListener('click', () => newRound(true));
      $('#go').focus();
      return;
    }
    round = shuffle(left).slice(0, 7);
    i = 0;
    next();
  };
  const mc = (c) => {
    const byMeaning = S.set.front === 'm';
    const opts = cardChoices(c, d.cards, byMeaning ? 'h' : 'm');
    if (opts.length < 2) { written(c); return; } // every other card means the same
    $('#stage').innerHTML = `${head()}<div class="q">
      <div class="prompt"><span class="label">${byMeaning ? 'Pilih hanzinya' : 'Pilih artinya'}</span>${byMeaning ? `<div class="bigm">${esc(c.m)}</div>` : `${grid(c)}${S.set.showPy ? `<div class="pyb">${py(c.p)}</div>` : ''}${sayBtn(c.h, undefined, c.p)}`}</div>
      <div class="opts">${opts.map((o, k) => `<button type="button" class="opt" data-id="${esc(o.id)}"><kbd>${k + 1}</kbd>${byMeaning ? `<span class="hz">${hz(o)}</span>` : esc(o.m)}</button>`).join('')}</div>
      <div id="fb"></div></div>`;
    $$('.opt').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.id === c.id;
      $$('.opt').forEach((x) => { x.disabled = true; if (x.dataset.id === c.id) x.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      c.lv = ok ? 1 : 0;
      noteAnswer(c, ok);
      if (ok) say(c.h, c.p);
      studied(ok ? 1 : 0, 1); save();
      feedback(ok, c);
    }));
  };
  const written = (c) => {
    $('#stage').innerHTML = `${head()}<div class="q">
      <div class="prompt"><span class="label">Tulis pinyin kata ini</span>${grid(c)}<div class="muted" style="font-size:18px;font-weight:600">${esc(c.m)}</div>${sayBtn(c.h, undefined, c.p)}</div>
      <form id="f" class="field" autocomplete="off"><label for="ans">Pinyin ${S.set.strict ? 'dengan nada (angka atau tanda)' : '(nada boleh diabaikan)'}</label>
        <input type="text" id="ans" autocapitalize="off" spellcheck="false" placeholder="${S.set.strict ? 'mis. ni3 hao3' : 'mis. ni hao'}">
        ${S.set.strict ? pinyinPad() : ''}
        <div class="row"><button class="btn primary grow" id="check">Periksa</button><button type="button" class="btn ghost" id="idk">Tidak tahu</button></div></form>
      <div id="fb"></div></div>`;
    const input = $('#ans');
    input.focus();
    bindPad(input);
    const grade = (val) => {
      if (answered) return;
      answered = true;
      const ok = pinyinMatches(val, c.p, { strictTones: S.set.strict });
      c.lv = ok ? 2 : 1;
      beforeOver = { miss: c.miss, okrun: c.okrun };
      noteAnswer(c, ok);
      say(c.h, c.p);
      studied(ok ? 1 : 0, 1); save();
      $('#f').hidden = true;
      feedback(ok, c, val, !ok && val);
    };
    $('#f').addEventListener('submit', (e) => { e.preventDefault(); if (input.value.trim()) grade(input.value); });
    $('#idk').addEventListener('click', () => grade(''));
  };
  let beforeOver = null; // a typed answer's "Jawaban saya benar" undoes its wrong mark
  const feedback = (ok, c, typed = '', canOverride = false) => {
    $('#fb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">${ok ? 'Benar!' : typed ? `Kurang tepat. Jawaban Anda: ${esc(typed)}` : 'Belum tepat.'}
      <span class="ans"><span class="hz" style="font-size:22px">${hz(c)}</span> ${py(c.p)}: ${esc(c.m)}</span></div>
      <div class="row" style="margin-top:10px">${canOverride ? '<button type="button" class="btn ghost" id="over">Jawaban saya benar</button>' : ''}<button type="button" class="btn primary grow" id="cont">Lanjut</button></div>`;
    $('#over')?.addEventListener('click', () => {
      c.lv = 2;
      if (beforeOver) { Object.assign(c, beforeOver); noteAnswer(c, true); }
      save(); i++; next();
    });
    $('#cont').addEventListener('click', () => { i++; next(); });
    $('#cont').focus();
  };
  const finished = () => {
    $('#stage').innerHTML = `${head()}${scoreHtml(cards.length, 'Semua kartu dikuasai', 'Pertahankan hafalan Anda dengan Ulasan berjarak: kartu akan muncul kembali tepat sebelum terlupa.', 100)}
      <div class="row"><a class="btn primary" href="#review/${esc(d.id)}">Mulai Ulasan</a><button type="button" class="btn" id="restart">Ulangi dari awal</button></div>`;
    $('#restart').addEventListener('click', () => { cards.forEach((c) => { c.lv = 0; }); save(); round = []; newRound(true); });
  };
  app.innerHTML = `${setTop(d, 'Belajar')}<div class="page study" id="stage"></div>`;
  const keys = (e) => {
    if (e.target.matches('input, textarea')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) $$('.opt')[n - 1]?.click();
  };
  document.addEventListener('keydown', keys);
  cleanup = () => document.removeEventListener('keydown', keys);
  newRound(true);
}

/* ---------- test ---------- */

/** Whether a word is used in some meaning, so typing it is an answer of its own and not a slip. */
let slipWords = null; let slipFrom = null;
function isMeaningWord(w) {
  if (slipFrom !== WORDS) { slipFrom = WORDS; slipWords = meaningWords(WORDS || []); }
  return slipWords.has(w);
}
function testView(d) {
  const cards = pool(d);
  const setup = () => {
    app.innerHTML = `${setTop(d, 'Tes')}<div class="page study">
      <form id="cfg" class="q">
        <div class="field"><label for="nq">Jumlah soal (maks. ${cards.length})</label><input type="number" id="nq" min="1" max="${cards.length}" value="${Math.min(15, cards.length)}"></div>
        <div class="field"><span class="lab">Jenis soal</span>
          <label class="switch"><input type="checkbox" name="t" value="mc" checked> Pilihan ganda: hanzi → arti</label>
          <label class="switch"><input type="checkbox" name="t" value="mcr" checked> Pilihan ganda: arti → hanzi</label>
          <label class="switch"><input type="checkbox" name="t" value="tf" checked> Benar atau salah</label>
          <label class="switch"><input type="checkbox" name="t" value="py" checked> Tulis pinyin</label>
          <label class="switch"><input type="checkbox" name="t" value="wm"> Tulis arti</label></div>
        <button class="btn primary">Buat tes</button></form></div>`;
    $('#cfg').addEventListener('submit', (e) => {
      e.preventDefault();
      const types = $$('[name=t]:checked').map((x) => x.value);
      if (!types.length) { toast('Pilih minimal satu jenis soal.'); return; }
      const n = Math.max(1, Math.min(cards.length, Number($('#nq').value) || 10));
      run(shuffle(cards).slice(0, n).map((c, k) => build(c, types[k % types.length])));
    });
  };
  const build = (c, type) => {
    if (cards.length < 2 && type !== 'py' && type !== 'wm') type = 'py';
    if (type === 'tf') {
      const truth = Math.random() < 0.5;
      const other = shuffle(cards.filter((x) => !alike(x, c)))[0];
      return { c, type, truth: truth || !other, shown: truth || !other ? c : other };
    }
    if (type === 'mc' || type === 'mcr') {
      const opts = cardChoices(c, d.cards, type === 'mc' ? 'm' : 'h');
      if (opts.length > 1) return { c, type, opts };
      type = 'py'; // every other card means the same
    }
    return { c, type };
  };
  const run = (qs) => {
    app.innerHTML = `${setTop(d, 'Tes')}<form class="page study" id="test" autocomplete="off">
      ${qs.map((q, k) => {
        const c = q.c;
        const n = `<span class="n">${k + 1} dari ${qs.length}</span>`;
        if (q.type === 'mc' || q.type === 'mcr') {
          return `<fieldset class="tq" data-k="${k}" style="margin:0">${n}<legend class="sr" style="display:none">Soal ${k + 1}</legend>
            <div class="prompt">${q.type === 'mc' ? `<span class="hz" style="font-size:40px">${hz(c)}</span>` : `<b style="font-size:20px">${esc(c.m)}</b>`}</div>
            <div class="opts">${q.opts.map((o) => `<label class="opt"><input type="radio" name="q${k}" value="${esc(o.id)}" style="accent-color:var(--accent)">${q.type === 'mc' ? esc(o.m) : `<span class="hz">${hz(o)}</span>`}</label>`).join('')}</div></fieldset>`;
        }
        if (q.type === 'tf') {
          return `<fieldset class="tq" data-k="${k}" style="margin:0">${n}<div class="row" style="font-size:20px"><span class="hz" style="font-size:36px">${hz(c)}</span><span class="muted">artinya</span><b>${esc(q.shown.m)}</b></div>
            <div class="opts"><label class="opt"><input type="radio" name="q${k}" value="1" style="accent-color:var(--accent)">Benar</label><label class="opt"><input type="radio" name="q${k}" value="0" style="accent-color:var(--accent)">Salah</label></div></fieldset>`;
        }
        return `<div class="tq" data-k="${k}">${n}<div class="row"><span class="hz" style="font-size:36px">${hz(c)}</span>${q.type === 'py' ? `<span class="muted">${esc(c.m)}</span>` : py(c.p)}</div>
          <input type="text" name="q${k}" aria-label="Jawaban soal ${k + 1}" autocapitalize="off" spellcheck="false" placeholder="${q.type === 'py' ? 'pinyin, mis. ni3 hao3' : 'arti dalam bahasa Indonesia'}"></div>`;
      }).join('')}
      <button class="btn primary wide">Kirim jawaban</button></form>`;
    guard = { msg: 'Keluar dari tes ini? Jawaban Anda belum dinilai dan akan hilang.', dirty: () => [...new FormData($('#test')).values()].some((v) => v.trim()) };
    $('#test').addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const blank = qs.filter((q, k) => { const el = form.elements[`q${k}`]; return !(el?.value ?? '').trim(); }).length;
      const go = () => grade(qs, form);
      if (blank) ask(`${blank} soal belum dijawab. Kirim jawaban sekarang?`, 'Kirim').then((y) => y && go()); else go();
    });
  };
  const grade = (qs, form) => {
    guard = null;
    let right = 0;
    const res = qs.map((q, k) => {
      const v = (form.elements[`q${k}`]?.value ?? '').trim();
      let ok = false;
      if (q.type === 'mc' || q.type === 'mcr') ok = v === q.c.id;
      else if (q.type === 'tf') ok = v !== '' && (v === '1') === q.truth;
      else if (q.type === 'py') ok = pinyinMatches(v, q.c.p, { strictTones: S.set.strict });
      else ok = meaningMatches(v, q.c.m, isMeaningWord);
      if (ok) right++;
      if (!ok && q.c.lv >= 2) q.c.lv = 1;
      noteAnswer(q.c, ok);
      return { q, ok, v };
    });
    studied(right, qs.length); save();
    const pct = Math.round((right / qs.length) * 100);
    const wrong = res.filter((r) => !r.ok);
    app.innerHTML = `${setTop(d, 'Tes')}<div class="page study">
      ${scoreHtml(`${pct}%`, `${right} dari ${qs.length} benar`, pct === 100 ? 'Sempurna.' : pct >= 80 ? 'Bagus, tinggal sedikit lagi.' : 'Ulangi kartu yang salah di mode Belajar.', pct)}
      ${wrong.length ? `<div class="sec"><h2>Perlu diulang (${wrong.length})</h2><ul class="terms">${wrong.map((r) => `<li><div><span class="h">${hz(r.q.c)}</span><span class="p">${py(r.q.c.p)}</span><div class="m">${esc(r.q.c.m)}</div>${r.v && !['mc', 'mcr', 'tf'].includes(r.q.type) ? `<div class="m" style="color:var(--bad)">Jawaban Anda: ${esc(r.v)}</div>` : ''}</div>${sayBtn(r.q.c.h, undefined, r.q.c.p)}</li>`).join('')}</ul></div>` : ''}
      <div class="row"><button type="button" class="btn primary" id="again">Tes baru</button><a class="btn" href="#learn/${esc(d.id)}">Lanjutkan ke mode Belajar</a></div></div>`;
    $('#again').addEventListener('click', setup);
    window.scrollTo(0, 0);
  };
  setup();
}

/* ---------- match ---------- */

function matchView(d) {
  let timer = 0; let start = 0; let penalty = 0;
  const play = () => {
    const picks = apart(pool(d), 6);
    const tiles = shuffle(picks.flatMap((c) => [{ id: c.id, side: 'h', c }, { id: c.id, side: 'm', c }]));
    let sel = null; let left = picks.length;
    penalty = 0;
    $('#stage').innerHTML = `<div class="row" style="justify-content:space-between"><span class="timer" id="clock">0.0</span><span class="muted">${d.best ? `Rekor ${(d.best / 1000).toFixed(1)} dtk` : 'Cocokkan hanzi dengan artinya'}</span></div>
      <div class="board">${tiles.map((t, k) => `<button type="button" class="cell" data-k="${k}">${t.side === 'h' ? `<span class="hz${hanCount(t.c.h) >= 5 ? ' l5' : hanCount(t.c.h) >= 3 ? ' l3' : ''}">${hz(t.c)}</span>` : esc(t.c.m)}</button>`).join('')}</div>`;
    start = performance.now();
    clearInterval(timer);
    timer = setInterval(() => { const el = $('#clock'); if (el) el.textContent = ((performance.now() - start + penalty) / 1000).toFixed(1); }, 100);
    $$('.cell').forEach((b) => b.addEventListener('click', () => {
      const t = tiles[b.dataset.k];
      if (!sel) { sel = b; b.classList.add('sel'); if (t.side === 'h') say(t.c.h, t.c.p); return; }
      if (sel === b) { b.classList.remove('sel'); sel = null; return; }
      const s = tiles[sel.dataset.k];
      if (s.id === t.id && s.side !== t.side) {
        sel.classList.add('gone'); b.classList.add('gone');
        sel = null; left--;
        if (!left) finish();
      } else {
        penalty += 1000;
        const a = sel; [a, b].forEach((x) => { x.classList.add('bad'); shake(x); });
        setTimeout(() => { a.classList.remove('bad', 'sel'); b.classList.remove('bad'); }, 450);
        sel = null;
      }
    }));
  };
  const finish = () => {
    clearInterval(timer);
    const ms = Math.round(performance.now() - start + penalty);
    const record = !d.virtual && (!d.best || ms < d.best); // a set made on the spot keeps none
    if (record) { d.best = ms; d.starter = false; }
    studied(); save();
    $('#stage').innerHTML = `${scoreHtml((ms / 1000).toFixed(1), record ? 'Rekor baru!' : 'Selesai', `detik${penalty ? `, termasuk ${penalty / 1000} dtk hukuman salah pasang` : ''}.${d.best ? ` Rekor: ${(d.best / 1000).toFixed(1)} dtk.` : ''}`, record ? 100 : 60)}
      <button type="button" class="btn primary" id="again">Ulangi permainan</button>`;
    $('#again').addEventListener('click', play);
  };
  app.innerHTML = `${setTop(d, 'Cocokkan')}<div class="page study" id="stage"></div>`;
  if (apart(pool(d), 2).length < 2) { $('#stage').innerHTML = '<p class="muted">Butuh minimal 2 kartu yang artinya berbeda.</p>'; return; }
  cleanup = () => clearInterval(timer);
  play();
}

/* ---------- shared by the listening, tone and writing drills ---------- */

const ROUND = 10;
/** The bar and the count of a drill; `chip` stands at the right end. */
function drillHead(k, n, right, chip = '') {
  return `<div class="progress"><i style="width:${(k / n) * 100}%"></i></div>
    <div class="lvl"><span><b>${k + 1 > n ? n : k + 1}</b> dari ${n}</span>·<span><b>${right}</b> benar</span>${chip}</div>`;
}
/** Changes how a drill is answered; what it is now stands on it. */
const wayBtn = (id, way) => `<button type="button" class="chip" id="${id}">${icon('swap')} Jawab: ${way}</button>`;
/** Counts a graded answer towards "Kata sering salah" (web/lib/hard.js). */
function noteAnswer(c, ok) {
  const r = markAnswer(c, ok);
  if (r.miss || c.miss) Object.assign(c, r);
  // A word missed again and again is not "dikuasai", so Belajar asks it again.
  if (r.miss >= 2 && c.lv >= 2) c.lv = 1;
}
/** A wrong answer in any drill sends a mastered card back to "recognised" in Belajar. */
function drillMark(c, ok) {
  noteAnswer(c, ok);
  if (!ok && c.lv >= 2) c.lv = 1;
  studied(ok ? 1 : 0, 1); save();
}
function drillDone(d, results, again) {
  const right = results.filter((r) => r.ok).length;
  const pct = Math.round((right / results.length) * 100);
  const wrong = results.filter((r) => !r.ok);
  $('#stage').innerHTML = `${scoreHtml(`${pct}%`, `${right} dari ${results.length} benar`, pct === 100 ? 'Sempurna.' : pct >= 80 ? 'Bagus, sedikit lagi sempurna.' : 'Ulangi ronde ini, atau pelajari terlebih dahulu di mode Kartu.', pct)}
    ${wrong.length ? `<div class="sec"><h2>Perlu diulang (${wrong.length})</h2><ul class="terms">${wrong.map((r) => `<li><div><span class="h">${hz(r.c)}</span><span class="p">${py(r.c.p)}</span><div class="m">${esc(r.c.m)}</div>${r.note ? `<div class="m" style="color:var(--bad)">${esc(r.note)}</div>` : ''}</div>${sayBtn(r.c.h, undefined, r.c.p)}</li>`).join('')}</ul></div>` : ''}
    <div class="row"><button type="button" class="btn primary" id="again">Mulai ronde baru</button>${wrong.length ? '<button type="button" class="btn" id="redo">Ulangi soal yang salah</button>' : ''}<a class="btn ghost" href="${setPage(d)}">Selesai</a></div>`;
  $('#again').addEventListener('click', () => again());
  $('#redo')?.addEventListener('click', () => again(wrong.map((r) => r.c)));
  fromTop();
}
const plainHz = (c) => `<span class="hz">${esc(zh(c.h, c.p))}</span>`;
const playBtns = (c) => `<div class="row" style="justify-content:center"><button type="button" class="btn primary big-say" id="play">${icon('sound')} Putar</button><button type="button" class="btn" id="slow">Pelan</button></div>`;
function bindPlay(c) {
  $('#play').addEventListener('click', () => say(c.h, c.p));
  $('#slow').addEventListener('click', () => say(c.h, c.p, 0.45));
}

/* ---------- listen: hear a word, pick or type it ---------- */

function listenView(d) {
  const all = pool(d);
  let qs = []; let i = 0; let results = [];
  const start = (only) => {
    qs = shuffle(only || all).slice(0, ROUND); i = 0; results = [];
    ask1();
  };
  const ask1 = () => {
    if (i >= qs.length) { drillDone(d, results, start); return; }
    const c = qs[i];
    const typing = S.set.listenMode === 'py' || all.length < 2;
    const right = results.filter((r) => r.ok).length;
    $('#stage').innerHTML = `${drillHead(i, qs.length, right, wayBtn('lmode', S.set.listenMode === 'py' ? 'tulis pinyin' : 'pilih hanzi'))}<div class="q">
      <div class="prompt"><span class="label">${typing ? 'Dengarkan, lalu tulis pinyin kata tersebut' : 'Dengarkan, lalu pilih kata yang Anda dengar'}</span>${playBtns(c)}</div>
      ${typing ? `<form id="f" class="field" autocomplete="off"><label for="ans">Pinyin ${S.set.strict ? 'dengan nada (angka atau tanda)' : '(nada boleh diabaikan)'}</label>
        <input type="text" id="ans" autocapitalize="off" spellcheck="false" placeholder="${S.set.strict ? 'mis. ni3 hao3' : 'mis. ni hao'}">${S.set.strict ? pinyinPad() : ''}
        <div class="row"><button class="btn primary grow">Periksa</button><button type="button" class="btn ghost" id="idk">Tidak tahu</button></div></form>`
        : `<div class="opts">${listenChoices(c, d.cards).map((o, k) => `<button type="button" class="opt" data-id="${esc(o.id)}"><kbd>${k + 1}</kbd>${plainHz(o)}</button>`).join('')}</div>`}
      <div id="fb"></div></div>`;
    bindPlay(c);
    say(c.h, c.p);
    let done = false;
    const finish = (ok, note = '') => {
      if (done) return;
      done = true;
      results.push({ c, ok, note });
      drillMark(c, ok);
      $('#fb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">${ok ? 'Benar!' : note ? `Kurang tepat. ${esc(note)}` : 'Belum tepat.'}
        <span class="ans"><span class="hz" style="font-size:22px">${hz(c)}</span> ${py(c.p)}: ${esc(c.m)}</span></div>
        <div class="row" style="margin-top:10px"><button type="button" class="btn primary grow" id="cont">Lanjut</button></div>`;
      $('#cont').addEventListener('click', () => { i++; ask1(); });
      $('#cont').focus();
    };
    if (typing) {
      const input = $('#ans');
      input.focus();
      bindPad(input);
      $('#f').addEventListener('submit', (e) => {
        e.preventDefault();
        if (!input.value.trim()) return;
        $('#f').hidden = true;
        const ok = pinyinMatches(input.value, c.p, { strictTones: S.set.strict });
        finish(ok, ok ? '' : `Jawaban Anda: ${input.value.trim()}`);
      });
      $('#idk').addEventListener('click', () => { $('#f').hidden = true; finish(false); });
    } else {
      $$('.opt').forEach((b) => b.addEventListener('click', () => {
        if (done) return;
        const ok = b.dataset.id === c.id;
        $$('.opt').forEach((x) => { x.disabled = true; if (x.dataset.id === c.id) x.classList.add('right'); });
        if (!ok) b.classList.add('wrong');
        finish(ok, ok ? '' : `Anda memilih ${d.cards.find((x) => x.id === b.dataset.id)?.h || ''}.`);
      }));
    }
  };
  app.innerHTML = `${setTop(d, 'Dengar')}<div class="page study"><div id="stage"></div></div>`;
  $('#stage').addEventListener('click', (e) => {
    if (!e.target.closest('#lmode')) return;
    S.set.listenMode = S.set.listenMode === 'py' ? 'mc' : 'py';
    save();
    listenView(d);
  });
  const keys = (e) => {
    if (e.target.matches('input, textarea')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) $$('.opt')[n - 1]?.click();
    if (e.key === ' ') { e.preventDefault(); $('#play')?.click(); }
  };
  document.addEventListener('keydown', keys);
  cleanup = () => document.removeEventListener('keydown', keys);
  if (!all.length) { $('#stage').innerHTML = '<p class="muted">Set ini belum punya kartu.</p>'; return; }
  start();
}

/* ---------- tones: hear a word, mark the tone of each syllable ---------- */

const TONE_KEYS = [[1, 'ˉ', 'datar'], [2, 'ˊ', 'naik'], [3, 'ˇ', 'turun-naik'], [4, 'ˋ', 'turun'], [5, '·', 'netral']];
function tonesView(d) {
  const all = pool(d).filter((c) => toneTargets(c.p, c.h).length);
  let qs = []; let i = 0; let results = [];
  const start = (only) => { qs = shuffle(only || all).slice(0, ROUND); i = 0; results = []; ask1(); };
  const ask1 = () => {
    if (i >= qs.length) { drillDone(d, results, start); return; }
    const c = qs[i];
    const ts = toneTargets(c.p, c.h);
    const picks = ts.map(() => 0);
    const right = results.filter((r) => r.ok).length;
    $('#stage').innerHTML = `${drillHead(i, qs.length, right)}<div class="q">
      <div class="prompt"><span class="label">Dengarkan, lalu pilih nada setiap suku kata</span>
        <div class="hz" style="font-size:44px">${esc(zh(c.h, c.p))}</div><div class="muted" style="font-weight:600">${esc(c.m)}</div>${playBtns(c)}</div>
      <div class="tone-grid">${ts.map((t, k) => `<div class="tone-col" data-k="${k}"><b class="syl" id="syl${k}">${esc(t.plain)}</b>${t.char ? `<span class="hz">${esc(zh(t.char, t.plain))}</span>` : ''}
        ${TONE_KEYS.map(([n, mark, name]) => `<button type="button" class="tone-btn t${n}" data-t="${n}" aria-pressed="false" aria-label="Suku kata ${k + 1}: nada ${n === 5 ? 'netral' : n} (${name})">${n === 5 ? '<small>netral</small>' : `${n}<small>${mark}</small>`}</button>`).join('')}</div>`).join('')}</div>
      <button type="button" class="btn primary wide" id="check" disabled>Periksa</button>
      <p class="muted" style="font-size:13px">Nada ditulis seperti di kamus. Perubahan nada <span class="hz">不</span> (bù) dan <span class="hz">一</span> (yī), serta nada 3 yang dibaca nada 2 sebelum nada 3, juga diterima.</p>
      <div id="fb"></div></div>`;
    bindPlay(c);
    say(c.h, c.p);
    let done = false;
    const pick = (k, n) => {
      if (done) return;
      picks[k] = n;
      $$(`.tone-col[data-k="${k}"] .tone-btn`).forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.t) === n)));
      $('#check').disabled = picks.some((x) => !x);
    };
    $$('.tone-btn').forEach((b) => b.addEventListener('click', () => pick(Number(b.closest('.tone-col').dataset.k), Number(b.dataset.t))));
    $('#check').addEventListener('click', () => {
      if (done || picks.some((x) => !x)) return;
      done = true;
      const marks = gradeTones(ts, picks);
      const ok = marks.every(Boolean);
      marks.forEach((m, k) => $(`.tone-col[data-k="${k}"]`).classList.add(m ? 'right' : 'wrong'));
      $$('.tone-btn').forEach((b) => { b.disabled = true; });
      results.push({ c, ok, note: ok ? '' : `Nada Anda: ${picks.map((x) => (x === 5 ? 'netral' : x)).join(' ')}` });
      drillMark(c, ok);
      $('#check').hidden = true;
      $('#fb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">${ok ? 'Benar!' : 'Ada nada yang belum tepat.'}
        <span class="ans"><span class="hz" style="font-size:22px">${hz(c)}</span> ${py(c.p)}: ${esc(c.m)}</span></div>
        <div class="row" style="margin-top:10px"><button type="button" class="btn primary grow" id="cont">Lanjut</button></div>`;
      $('#cont').addEventListener('click', () => { i++; ask1(); });
      $('#cont').focus();
    });
    // Keyboard: 1–5 fills the next empty syllable, Enter checks.
    keyPick = (n) => { const k = picks.findIndex((x) => !x); pick(k < 0 ? picks.length - 1 : k, n); };
  };
  let keyPick = () => {};
  app.innerHTML = `${setTop(d, 'Nada')}<div class="page study" id="stage"></div>`;
  const keys = (e) => {
    if (e.target.matches('input, textarea')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 5) keyPick(n);
    if (e.key === ' ') { e.preventDefault(); $('#play')?.click(); }
  };
  document.addEventListener('keydown', keys);
  cleanup = () => document.removeEventListener('keydown', keys);
  if (!all.length) { $('#stage').innerHTML = '<p class="muted">Set ini belum punya kartu dengan pinyin.</p>'; return; }
  start();
}

/* ---------- write: draw each hanzi stroke by stroke (Hanzi Writer) ---------- */

let writerLib = null;
function loadWriter() {
  writerLib ||= new Promise((resolve, reject) => {
    if (window.HanziWriter) { resolve(window.HanziWriter); return; }
    const s = document.createElement('script');
    s.src = 'vendor/hanzi-writer.min.js';
    s.onload = () => resolve(window.HanziWriter);
    s.onerror = () => { writerLib = null; reject(new Error('Hanzi Writer tidak dapat dimuat')); };
    document.head.append(s);
  });
  return writerLib;
}
/** Stroke data: bundled for every hanzi in the repo's sets, otherwise from jsDelivr. */
const strokeCache = new Map();
function strokeData(ch) {
  if (!strokeCache.has(ch)) {
    const local = `hanzi/${ch.codePointAt(0).toString(16)}.json`;
    const cdn = `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/${encodeURIComponent(ch)}.json`;
    const get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });
    strokeCache.set(ch, get(local).catch(() => get(cdn)).catch((e) => { strokeCache.delete(ch); throw e; }));
  }
  return strokeCache.get(ch);
}
const TONE_HEX = { light: ['#b5179e', '#d9600b', '#11743f', '#1d5fd1', '#7a706a'], dark: ['#e879d9', '#ffa94d', '#5fd385', '#78a9ff', '#a69c96'] };
function toneColor(tone) {
  const dark = document.documentElement.dataset.theme === 'dark'
    || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  return (dark ? TONE_HEX.dark : TONE_HEX.light)[(tone || 5) - 1];
}

function writeView(d) {
  const all = pool(d).filter((c) => writableChars(c.h).length);
  let qs = []; let i = 0; let results = [];
  let writer = null; let side = 0; // side: the width of the square that the writer draws in
  let asked = 0; // which drawing of the screen is the present one: what an older one still waits for must not reach this one
  // The writing square gets all the room that is left with the word above it and the buttons under it still
  // on the screen. Measured, because a meaning takes one line or three; never too small for a finger. It keeps
  // 24px from the sides of the screen, where Android takes a stroke to the right for its Back gesture.
  const fit = () => {
    const box = $('#pad'); if (!box) return;
    const r = box.getBoundingClientRect(); const end = $('#wtools').getBoundingClientRect();
    const under = end.top >= r.bottom ? end.bottom - r.bottom : 0; // in landscape the buttons stand beside it
    box.style.width = `min(${box.parentElement.clientWidth}px, 100vw - 48px, 560px, max(220px, ${Math.round(innerHeight - r.top - scrollY - under - 12)}px - var(--bottom)))`;
    if (writer && box.clientWidth !== side) { side = box.clientWidth; writer.updateDimensions({ width: side, height: side }); }
  };
  const start = (only) => { qs = shuffle(only || all).slice(0, ROUND); i = 0; results = []; ask1(); };
  const ask1 = async () => {
    if (i >= qs.length) { drillDone(d, results, start); return; }
    const c = qs[i];
    const mine = ++asked; const live = () => mine === asked && Boolean($('#pad'));
    const chars = writableChars(c.h);
    const tones = tonePieces(c.h, 'hanzi', c.p).filter((x) => /\p{Script=Han}/u.test(x.text)).map((x) => x.tone);
    // Per goresan: each stroke is checked in order (hanzi-writer). Bebas: the whole hanzi is drawn
    // in any order, then read by the handwriting recogniser (web/lib/hwr.js), as in Cari Kata.
    const free = Boolean(S.set.writeFree);
    let k = 0; let mistakes = 0; let skipped = 0; let missed = 0;
    let passed = 0; let lost = 0; // hanzi left out: with Lewati (each also counts as 3 mistakes), or without stroke data
    const right = results.filter((r) => r.ok).length;
    $('#stage').classList.add('wpage');
    $('#stage').innerHTML = `<div class="q wq"><div class="whead">${drillHead(i, qs.length, right)}
      <div class="seg wmode" role="radiogroup" aria-label="Cara menulis">${[['', 'Per goresan'], ['1', 'Bebas']].map(([v, t]) => `<label><input type="radio" name="wmode" value="${v}" ${free === Boolean(v) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>
      <div class="prompt">
        <div class="row wpy"><div class="write-done" id="wdone" ${chars.length > 1 ? '' : 'hidden'}>${chars.map((ch, n) => `<span class="tzg sm" data-n="${n}"><span></span></span>`).join('')}</div>
          <div class="wsay"><span class="pyb">${py(c.p)}</span>${sayBtn(c.h, undefined, c.p)}</div></div><div class="muted" style="font-weight:600">${esc(c.m)}</div></div>
      <div class="tzg writer" id="pad" role="group" aria-label="Kotak untuk menulis hanzi"></div>
      <div class="row wkeys" id="wkeys" ${free ? '' : 'hidden'}><button type="button" class="btn" id="wundo" aria-label="Batalkan goresan terakhir" disabled>${icon('undo')}<span>Goresan</span></button><button type="button" class="btn" id="wclear" aria-label="Bersihkan papan" disabled>${icon('x')}<span>Bersihkan</span></button><button type="button" class="btn primary" id="wcheck" disabled>Periksa</button></div>
      <div class="wnote" id="wnote" role="status" aria-live="polite" ${free ? '' : 'hidden'}></div>
      <div class="row wtools" id="wtools"><button type="button" class="btn" id="demo">Lihat contoh</button><button type="button" class="btn" id="hint">Bayangan</button><button type="button" class="btn ghost" id="skip">Lewati</button></div>
      <div id="fb"></div></div>`;
    $('#hint').setAttribute('aria-pressed', String(Boolean(S.set.writeOutline)));
    document.querySelectorAll('input[name="wmode"]').forEach((r) => r.addEventListener('change', () => {
      S.set.writeFree = Boolean(r.value); save();
      writer?.cancelQuiz?.(); writer = null; ask1();
    }));
    let HW = null; let pad = null; let tries = 0; let shown = false;
    fit();
    const note = (t) => { const el = $('#wnote'); if (el) el.textContent = t; };
    const markChar = (n, good) => {
      const el = $(`#wdone [data-n="${n}"]`);
      if (!el) return;
      el.firstElementChild.textContent = chars[n];
      el.firstElementChild.className = `t${tones[n] || 5}`;
      el.classList.add(good ? 'good' : 'meh');
      if (!good) missed++;
    };
    let due = 0; // a hanzi is finished and the next one about to come
    const after = (good) => { markChar(k, good); k++; due = setTimeout(nextChar, 550); };
    const strokeChar = async () => {
      pad = null; $('#wkeys').hidden = true;
      if (!HW) {
        try { HW = await loadWriter(); } catch (e) { if (live()) $('#pad').innerHTML = `<p class="muted" style="padding:12px">${esc(e.message)}</p>`; return; }
      }
      if (!live()) return;
      $('#pad').innerHTML = '';
      side = $('#pad').clientWidth || 280;
      writer = HW.create($('#pad'), chars[k], {
        width: side, height: side, padding: 14,
        showOutline: Boolean(S.set.writeOutline), showCharacter: false,
        strokeColor: toneColor(tones[k]), drawingColor: toneColor(tones[k]), highlightColor: '#f2b53c', outlineColor: 'rgba(120,112,106,.28)',
        drawingWidth: 26, showHintAfterMisses: 3, highlightOnComplete: true, strokeAnimationSpeed: 1.4, delayBetweenStrokes: 180,
        charDataLoader: (ch, onLoad, onError) => { strokeData(ch).then(onLoad, onError); },
        onLoadCharDataError: () => {
          if (!live()) return;
          toast(`Data goresan ${chars[k]} tidak tersedia${navigator.onLine ? '' : ' tanpa koneksi internet'}. Hanzi ini dilewati.`);
          skipped++; lost++; markChar(k, false); k++; nextChar();
        },
      });
      writer.quiz({
        onMistake: () => { if (!strokeCut) mistakes++; },
        onComplete: (sum) => after(sum.totalMistakes <= 2),
      });
    };
    const freeChar = async () => {
      writer = null; tries = 0; shown = false;
      $('#pad').innerHTML = '<p class="muted" style="padding:12px">Memuat…</p>';
      const ch = chars[k]; const at = k;
      // A hanzi the recogniser does not know is written stroke by stroke instead.
      const known = (await hwrLoad()) && (await hwrHas(ch));
      if (!live() || at !== k) return;
      if (!known) { note(`${ch} ditulis per goresan.`); strokeChar(); return; }
      $('#wkeys').hidden = false;
      pad = freePad($('#pad'), toneColor(tones[k]), (n) => { $('#wundo').disabled = $('#wclear').disabled = $('#wcheck').disabled = !n; });
      pad.ghost(S.set.writeOutline ? ch : '');
    };
    const nextChar = () => {
      clearTimeout(due); due = 0;
      if (!live()) return;
      if (k >= chars.length) { wordDone(); return; }
      if (free) freeChar(); else strokeChar();
    };
    const wordDone = () => {
      const ok = !passed && skipped < chars.length && (free ? missed === 0 && mistakes <= chars.length : mistakes <= chars.length * 2);
      const wrong = mistakes - 3 * passed;
      const slips = [passed + lost && `${passed + lost} hanzi dilewati`, wrong && `${wrong} ${free ? 'kali belum terbaca' : 'goresan salah'}`].filter(Boolean).join(', ');
      results.push({ c, ok, note: ok ? '' : `${slips}.` });
      drillMark(c, ok);
      $('#wtools').hidden = $('#wkeys').hidden = true;
      $('#stage').classList.remove('wpage'); // room to scroll the square above the answer
      say(c.h, c.p);
      $('#fb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">${ok ? (slips ? `Bagus! ${slips}.` : 'Sempurna!') : `${slips}. Silakan coba lagi nanti.`}
        <span class="ans"><span class="hz" style="font-size:22px">${hz(c)}</span> ${py(c.p)}: ${esc(c.m)}</span></div>
        <div class="row" style="margin-top:10px"><button type="button" class="btn primary grow" id="cont">Lanjut</button></div>`;
      $('#cont').addEventListener('click', () => { i++; ask1(); });
      $('#cont').focus();
    };
    $('#wundo').addEventListener('click', () => pad?.undo());
    $('#wclear').addEventListener('click', () => pad?.clear());
    $('#wcheck').addEventListener('click', async () => {
      if (!pad?.strokes.length) return;
      const ch = chars[k]; const at = k;
      $('#wcheck').disabled = true;
      const { chars: got, check } = await hwrCheck(pad.strokes.map((st) => st.slice()), ch);
      if (at !== k || !live()) return;
      $('#wcheck').disabled = false;
      const rank = got.indexOf(ch);
      // The best guess, or one of the next two (a near tie between look-alikes such as 己 and 已).
      if (rank >= 0 && rank < 3) {
        // Order and direction are only remarked on: the hanzi itself is right.
        const how = check?.order && check?.reversed ? ` Urutan dan arah goresan ${ch} belum tepat.`
          : check?.order ? ` Urutan goresan ${ch} belum tepat.` : check?.reversed ? ` Ada goresan ${ch} yang arahnya terbalik.` : '';
        note(`Benar.${rank ? ` (Mirip juga dengan ${got[0]}.)` : ''}${how}`);
        $('#wcheck').disabled = true; pad = null;
        after(!shown && tries <= 1);
        return;
      }
      tries++; mistakes++;
      if (tries >= 3 && !shown) { shown = true; pad.ghost(ch); note(`Terbaca sebagai ${got[0] || '?'}. Ikuti bayangannya, lalu periksa lagi.`); }
      else note(`Terbaca sebagai ${got[0] || '?'}. Coba lagi.`);
    });
    $('#demo').addEventListener('click', () => {
      if (pad) { if (!shown) { shown = true; mistakes++; } pad.ghost(chars[k]); return; }
      if (!writer || due) return;
      mistakes += 1; // watching the answer counts as one slip
      const w = writer;
      w.cancelQuiz();
      w.animateCharacter({ onComplete: (end) => {
        if (w !== writer || end?.canceled) return; // on to another hanzi meanwhile, or the example started once more
        w.hideCharacter(); w.quiz({ onMistake: () => { mistakes++; }, onComplete: () => after(false) });
      } });
    });
    $('#hint').addEventListener('click', () => {
      S.set.writeOutline = !S.set.writeOutline; save();
      $('#hint').setAttribute('aria-pressed', String(S.set.writeOutline));
      if (pad) pad.ghost(S.set.writeOutline || shown ? chars[k] : '');
      else if (S.set.writeOutline) writer?.showOutline(); else writer?.hideOutline();
    });
    $('#skip').addEventListener('click', () => {
      if (due) { nextChar(); return; } // it is written: only on to the next one sooner
      writer?.cancelQuiz(); writer = null; pad = null; mistakes += 3; passed++; skipped += free ? 1 : 0; markChar(k, false); k++; nextChar();
    });
    note('');
    nextChar();
  };
  app.innerHTML = `${setTop(d, 'Tulis')}<div class="page study" id="stage"></div>`;
  let wide = 0; // measured again when the phone is turned, not when a note under the square takes two lines
  const turned = new ResizeObserver(([e]) => { if (e.contentRect.width !== wide) { wide = e.contentRect.width; fit(); } });
  cleanup = () => { asked++; turned.disconnect(); writer?.cancelQuiz?.(); writer = null; };
  if (!all.length) { $('#stage').innerHTML = '<p class="muted">Set ini belum punya kartu berhanzi.</p>'; return; }
  turned.observe($('#stage'));
  start();
}

/* ---------- spaced-repetition review ---------- */

function reviewView(d) {
  const source = d ? pool(d) : allCards();
  let queue = reviewQueue(source, { newLimit: S.set.newLimit });
  let shown = false; let doneCount = 0;
  const total = queue.length;
  const draw = () => {
    if (!queue.length) return finished();
    const c = queue[0];
    const front = S.set.front === 'm' ? `<div class="bigm">${esc(c.m)}</div>` : `${grid(c)}${S.set.showPy ? `<div class="pyb">${py(c.p)}</div>` : ''}`;
    $('#stage').innerHTML = `<div class="count"><span>${doneCount} selesai</span><span>${queue.length} tersisa${isNew(c) ? ' · <span class="tag" style="margin:0">baru</span>' : ''}</span></div>
      <div class="progress"><i style="width:${(doneCount / Math.max(total, doneCount + queue.length)) * 100}%"></i></div>
      <div class="card-wrap"><div class="card" style="min-height:min(48vh,380px)"><div class="face">${sayBtn(c.h, 'icon plain say', c.p)}
        ${front}
        ${shown ? `${S.set.front === 'm' ? `${grid(c)}<div class="pyb">${py(c.p)}</div>` : `${S.set.showPy ? '' : `<div class="pyb">${py(c.p)}</div>`}<div class="mb">${esc(c.m)}</div>`}${exOf(c)}` : ''}
      </div></div></div>
      ${shown ? `<div class="rate">${RATINGS.map((r, k) => `<button type="button" class="r${k}" data-r="${k}">${r}<small>${intervalLabel(nextInterval(c, k))}</small></button>`).join('')}</div>`
        : '<button type="button" class="btn primary wide" id="show" style="min-height:60px">Tampilkan jawaban</button>'}`;
    readyCards(c, queue[1]);
    $('#show')?.addEventListener('click', () => { shown = true; say(c.h, c.p); draw(); });
    $$('[data-r]').forEach((b) => b.addEventListener('click', () => rate(Number(b.dataset.r))));
  };
  const rate = (r) => {
    const c = queue.shift();
    Object.assign(c, schedule(c, r));
    if (r !== 1) noteAnswer(c, r > 1);
    if (r === 0) queue.splice(Math.min(3, queue.length), 0, c); else doneCount++;
    const owner = S.decks.find((x) => x.cards.includes(c));
    if (owner) owner.starter = false;
    studied(r > 0 ? 1 : 0, 1); save();
    shown = false; draw();
  };
  const finished = () => {
    const tomorrow = source.filter((c) => !isNew(c) && c.due < Date.now() + 2 * 86400000 && c.due > Date.now()).length;
    $('#stage').innerHTML = `<div class="empty" data-cheer="${doneCount ? 1 : ''}">${emptyArt(doneCount ? 'selesai' : 'tidur', '好', 't3')}<h2>${doneCount ? `${doneCount} kartu selesai diulas` : 'Tidak ada yang perlu diulas'}</h2>
      <p class="muted">${tomorrow ? `${tomorrow} kartu dijadwalkan dalam 1–2 hari ke depan.` : 'Tambahkan kartu baru atau ubah batas kartu baru per sesi di Pengaturan.'}</p>
      <a class="btn primary" href="${d ? setPage(d) : '#'}">Selesai</a></div>`;
  };
  app.innerHTML = `${d ? setTop(d, 'Ulasan') : top('Semua set', { kicker: 'Ulasan' })}<div class="page study" id="stage"></div>`;
  const keys = (e) => {
    if (e.target.matches('input, textarea')) return;
    if ((e.key === ' ' || e.key === 'Enter') && $('#show')) { e.preventDefault(); $('#show').click(); }
    const n = Number(e.key);
    if (n >= 1 && n <= 4) $$('[data-r]')[n - 1]?.click();
  };
  document.addEventListener('keydown', keys);
  cleanup = () => document.removeEventListener('keydown', keys);
  draw();
}

/* ---------- sets from the repository ---------- */

async function getJSON(name, { remote = true } = {}) {
  if (remote) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 8000);
      const res = await fetch(`${REMOTE}${name}?t=${Date.now()}`, { signal: ctl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (res.ok) return await res.json();
    } catch (e) { /* offline: use the copy inside the app */ }
  }
  const res = await fetch(`decks/${name}`);
  if (!res.ok) throw new Error(`decks/${name}: ${res.status}`);
  return res.json();
}

/** A set of the library: the copy inside the app, so that nobody waits for the network, unless the library lists a newer edition. */
async function fetchSet(entry) {
  let file = await getJSON(entry.file, { remote: false }).catch(() => null);
  if (!file || (file.rev || 1) < (entry.rev || 1)) file = await getJSON(entry.file);
  const errs = validateDeckFile(file);
  if (errs.length) throw new Error(`${entry.file}: ${errs[0]}`);
  return file;
}

/** Files of sets that are likely to be added next, read ahead: { set id: its file, on the way }. */
const WARM = new Map();
const warmSet = (e) => { if (!WARM.has(e.id)) { const f = fetchSet(e); WARM.set(e.id, f); f.catch(() => WARM.delete(e.id)); } };

let syncing = null;
/** Adds new auto sets and updates added sets whose file changed. */
function syncDecks({ quiet = true } = {}) {
  if (syncing) return syncing;
  syncing = (async () => {
    let index;
    try { index = await getJSON('index.json'); } catch (e) { if (!quiet) toast('Pustaka tidak dapat dibuka.'); return 0; }
    const listed = JSON.stringify(S.library);
    S.library = (index.decks || []).map((e) => ({ id: e.id, file: e.file, title: e.title, desc: e.desc || '', count: e.count || 0, group: e.group || '', mark: e.mark || '', auto: Boolean(e.auto), rev: e.rev || 1 }));
    const { add, update } = plan(index, S.decks, S.removed);
    let changed = 0;
    for (const e of add) {
      try {
        const deck = deckFromFile(await fetchSet(e));
        if (!S.decks.some((d) => d.src === e.id)) { S.decks.push(deck); changed++; } // may have come in by a sync meanwhile
      } catch (err) { if (!quiet) toast(err.message); }
    }
    for (const e of update) {
      try {
        const file = await fetchSet(e);
        const deck = S.decks.find((d) => d.src === e.id);
        // In place, so a study screen open on this set keeps saving into it.
        if (deck && (deck.rev || 1) !== (file.rev || 1)) { adopt([deck], [mergeDeck(deck, file)]); accept(SIGS, [deck]); changed++; }
      } catch (err) { if (!quiet) toast(err.message); }
    }
    S.lastSync = Date.now();
    save();
    if (changed) wordsChanged();
    if (changed) toast(`${changed} set diperbarui dari repositori.`);
    else if (!quiet) toast('Semua set sudah dalam versi terbaru.');
    // This happens a moment after every start, mostly without any news: then the screen is left alone.
    const news = changed || JSON.stringify(S.library) !== listed;
    if (routeName === 'library' && (news || !quiet)) libraryView(null, null, true); else if (routeName === '' && changed) redraw();
    return changed;
  })().finally(() => { syncing = null; });
  return syncing;
}

/** Puts a set of the library in the app; how many cards came with it, 0 when it was there already. */
async function addSet(e) {
  const deck = deckFromFile(await (WARM.get(e.id) || fetchSet(e)));
  WARM.delete(e.id);
  if (S.decks.some((d) => d.src === e.id)) return 0;
  S.decks.push(deck);
  S.removed = S.removed.filter((x) => x !== e.id);
  return deck.cards.length;
}

let libOpenNow = new Set();
/** Pustaka: one collapsible group per level, compact rows like Quizlet. Groups start closed on every visit;
 * `keep` (a redraw after adding a set) keeps the open group open. */
function libraryView(_, __, keep = false) {
  if (!keep) libOpenNow = new Set();
  const have = new Map(S.decks.filter((d) => d.src).map((d) => [d.src, d]));
  const groups = [];
  for (const e of S.library) {
    const g = e.group || 'Set lainnya';
    let row = groups.find((x) => x.name === g);
    if (!row) groups.push(row = { name: g, items: [] });
    row.items.push(e);
  }
  const row = (e, sameDesc) => {
    const d = have.get(e.id);
    const mark = e.mark || (e.title.match(/\p{Script=Han}/u) || ['字'])[0];
    return `<div class="tile row lib"><span class="mini">${esc(mark)}</span>
      <span class="rbody"><h3>${esc(e.title.replace(/^HSK \d · /, ''))}</h3><span class="meta">${e.count} kata${e.desc && !sameDesc ? ` · ${esc(e.desc)}` : ''}</span></span>
      ${d ? `<a class="btn sm" href="#deck/${esc(d.id)}" aria-label="Buka ${esc(e.title)}">Buka</a>` : `<button type="button" class="btn sm" data-add="${esc(e.id)}" aria-label="Tambahkan ${esc(e.title)}">${icon('plus')} Tambah</button>`}</div>`;
  };
  app.innerHTML = `${top('Pustaka', { actions: '<button type="button" class="btn" id="sync">Periksa pembaruan</button>' })}
  <div class="page" style="display:flex;flex-direction:column;gap:12px">
    <p class="help">Set yang ditambahkan masuk ke <a href="#mine">Set saya</a> dan diperbarui otomatis; kemajuan Anda tetap tersimpan.</p>
    ${groups.length ? groups.map((g) => {
      const added = g.items.filter((e) => have.has(e.id)).length;
      const words = g.items.reduce((n, e) => n + (e.count || 0), 0);
      const left = g.items.length - added;
      const desc = g.items[0].desc || '';
      const same = g.items.every((e) => (e.desc || '') === desc);
      return `<details class="libgroup" data-group="${esc(g.name)}" ${libOpenNow.has(g.name) ? 'open' : ''}><summary><span class="fmark">${folderMark(g.name)}</span><span><h2>${esc(g.name)}</h2><small>${g.items.length} set · ${words} kata${added ? ` · ${added} ditambahkan` : ''}</small></span></summary>
        ${same && desc ? `<p class="help">${esc(desc)}</p>` : ''}
        ${left > 1 ? `<button type="button" class="btn" data-addall="${esc(g.name)}" style="margin:2px 0 10px">${icon('plus')} Tambahkan semua (${left})</button>` : ''}
        <div class="decks rows">${g.items.map((e) => row(e, same)).join('')}</div></details>`;
    }).join('') : '<div class="empty"><p>Pustaka sedang dimuat…</p></div>'}
    ${S.lastSync ? `<p class="help">Terakhir diperiksa ${new Date(S.lastSync).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}.</p>` : ''}
  </div>`;
  $('#sync').addEventListener('click', () => syncDecks({ quiet: false }));
  // One group open at a time keeps the page short.
  $$('details[data-group]').forEach((el) => el.addEventListener('toggle', () => {
    if (el.open) {
      libOpenNow = new Set([el.dataset.group]);
      $$('details[data-group][open]').forEach((o) => { if (o !== el) o.open = false; });
    } else libOpenNow.delete(el.dataset.group);
  }));
  $$('[data-add]').forEach((b) => b.addEventListener('click', async () => {
    const e = S.library.find((x) => x.id === b.dataset.add);
    b.disabled = true; b.textContent = 'Mengunduh…';
    try {
      const n = await addSet(e);
      save();
      wordsChanged();
      toast(`${e.title} berhasil ditambahkan (${n} kartu).`);
      libraryView(null, null, true);
    } catch (err) { toast(`Gagal menambahkan: ${err.message}`); b.disabled = false; b.textContent = 'Tambahkan'; }
  }));
  $$('[data-addall]').forEach((b) => b.addEventListener('click', async () => {
    const todo = S.library.filter((e) => (e.group || 'Set lainnya') === b.dataset.addall && !have.has(e.id));
    $$('[data-add], [data-addall]').forEach((x) => { x.disabled = true; });
    let done = 0; let cards = 0; let failed = 0;
    const queue = [...todo];
    const worker = async () => {
      for (let e = queue.shift(); e; e = queue.shift()) {
        try { cards += await addSet(e); } catch (err) { failed++; }
        done++;
        b.textContent = `Mengunduh ${done}/${todo.length}…`;
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    save();
    wordsChanged();
    toast(failed ? `${todo.length - failed} set berhasil ditambahkan, ${failed} gagal. Silakan coba lagi nanti.` : `${todo.length} set berhasil ditambahkan (${cards} kartu).`);
    libraryView(null, null, true);
  }));
  if (!S.library.length) syncDecks();
}

/* ---------- search ---------- */

/** Every word the app knows: the HSK library (dict.json) plus the user's own sets. */
let WORDS = [];
const wordHref = (h) => `#word/${encodeURIComponent(h)}`;
// The level (or EN) tag sits beside the pinyin, so on a narrow phone the meaning keeps its width.
const wordTag = (w) => levelOf(w.deck) || (/^lab-/.test(w.deck) ? 'Lab' : /^mesin-/.test(w.deck) ? 'Mesin' : /^cy-/.test(w.deck) ? 'Chengyu' : w.own && !w.dict ? 'Set Anda' : w.en ? 'EN' : '');
/** `find` (search results): what cuts a meaning into pieces, those searched for in bold. */
const wordRow = (w, find) => {
  const text = (x) => (find ? find(x).map(([t, on]) => (on ? `<b>${esc(t)}</b>` : esc(t))).join('') : esc(x));
  return `<li><a class="wrow" href="${wordHref(w.h)}"><span class="h">${hz(w)}</span><span class="p">${py(w.p)}</span>${wordTag(w) ? ` <span class="tag wtag"${w.en ? ' title="Belum ada terjemahan Indonesia; arti bahasa Inggris dari CC-CEDICT"' : ''}>${wordTag(w)}</span>` : ''}<div class="m${w.ced ? ' clamp' : ''}">${text(w.m)}</div>${w.also ? `<div class="also">juga: ${text(w.also)}</div>` : ''}</a>
  <div class="row keeprow">${sayBtn(w.h, undefined, w.p)}${keepBtn(w)}</div></li>`;
};

/* ＋ on a word (Cari Kata, word page) opens a menu of sets: the user's own sets and the topic
   sets (Laboratorium, Permesinan, Chengyu). Tick the sets the word should be a card in, or make a new
   one. ✓ means it is in at least one of them. "Kata dari kamus" is made the first time it is
   ticked; a topic set not added yet is added first. A card added to a library set is the
   user's own and stays when the set is updated (mergeDeck keeps cards without src). HSK
   sets are not offered: they are the HSK word list. */
const DICT_SET = 'Kata dari kamus';
const TOPICS = ['Laboratorium', 'Permesinan', 'Chengyu'];
const topicOf = (src) => TOPICS.find((t) => S.library.find((e) => e.id === src)?.group === t) || '';
const ownSets = () => S.decks.filter((d) => !d.src || topicOf(d.src));
const setsWith = (h) => ownSets().filter((d) => d.cards.some((c) => c.h === h));
const isKept = (h) => setsWith(h).length > 0;
const keepLabel = (h, on) => (on ? `${h} tersimpan sebagai kartu; ubah set` : `Simpan ${h} sebagai kartu`);
const keepBtn = (w) => {
  const on = isKept(w.h);
  return `<button type="button" class="icon plain keep" data-keep="${esc(w.h)}" data-kp="${esc(w.p)}" data-km="${esc(w.m)}" aria-pressed="${on}" aria-haspopup="dialog" aria-label="${esc(keepLabel(w.h, on))}" title="${on ? 'Tersimpan sebagai kartu' : 'Simpan sebagai kartu'}">${icon(on ? 'check' : 'plus')}</button>`;
};
/** Puts the card for h into the set (true) or takes it out (false). */
function keepIn(deck, h, p, m, on) {
  const at = deck.cards.findIndex((c) => c.h === h);
  if (on && at < 0) deck.cards.push(makeCard({ h, p, m }));
  if (!on && at >= 0) deck.cards.splice(at, 1);
}
function keepMenu(h, p, m) {
  document.getElementById('setpick')?.remove();
  const d = document.createElement('dialog');
  d.id = 'setpick';
  d.className = 'keys setpick';
  d.setAttribute('aria-labelledby', 'sp-t');
  let changed = false;
  const draw = () => {
    const mine = S.decks.filter((x) => !x.src);
    const rows = mine.some((x) => x.dict) ? mine : [{ id: '', title: DICT_SET, cards: [], dict: true, virtual: true }, ...mine];
    const pick = (x) => `<li><label><input type="checkbox" data-set="${esc(x.id)}" ${x.lib ? `data-lib="${esc(x.lib)}"` : ''} ${x.cards.some((c) => c.h === h) ? 'checked' : ''}>
        <span><b>${esc(x.title)}</b><small>${x.virtual ? 'Dibuat saat dicentang' : x.lib ? 'Set ini ditambahkan saat dicentang' : `${x.cards.length} kartu`}</small></span></label></li>`;
    // Each topic set: the added one, or the library entry (added when ticked).
    const topic = (t) => S.library.filter((e) => e.group === t).map((e) => {
      const have = S.decks.find((x) => x.src === e.id);
      const title = e.title.replace(new RegExp(`^${t}\\s*·\\s*`), '');
      return have ? { ...have, title } : { id: '', lib: e.id, title, cards: [] };
    });
    d.innerHTML = `<h2 id="sp-t">Simpan <span class="hz">${esc(zh(h, p))}</span> ke set</h2>
      <p class="help" style="margin:0 0 10px">${py(p)} · ${esc(m.length > 70 ? `${m.slice(0, 70)}…` : m)}</p>
      <div class="picks">
        <h3>Set saya</h3><ul>${rows.map(pick).join('')}</ul>
        ${TOPICS.map((t) => (topic(t).length ? `<h3>${t}</h3><ul>${topic(t).map(pick).join('')}</ul>` : '')).join('')}
      </div>
      <form class="newset" id="sp-new"><input id="sp-name" type="text" placeholder="Nama set baru" autocomplete="off" aria-label="Nama set baru"><button type="submit" class="btn">${icon('plus')} Buat</button></form>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button type="button" class="btn primary" id="sp-done">Selesai</button></div>`;
    d.querySelectorAll('[data-set]').forEach((cb) => cb.addEventListener('change', async () => {
      let deck = S.decks.find((x) => x.id === cb.dataset.set);
      if (!deck && cb.dataset.lib) {
        const entry = S.library.find((e) => e.id === cb.dataset.lib);
        cb.disabled = true;
        try {
          deck = S.decks.find((x) => x.src === entry.id) || deckFromFile(await fetchSet(entry));
          if (!S.decks.includes(deck)) S.decks.push(deck);
          S.removed = S.removed.filter((x) => x !== entry.id);
        } catch (err) {
          toast(`Set ini gagal dimuat: ${err.message}`);
          cb.checked = false; cb.disabled = false;
          return;
        }
      }
      if (!deck) {
        deck = makeDeck(DICT_SET, [], { dict: true });
        deck.desc = 'Kata yang disimpan dari Cari Kata.';
        S.decks.push(deck);
      }
      keepIn(deck, h, p, m, cb.checked);
      changed = true;
      save();
      toast(cb.checked ? `${h} disimpan di set “${deck.title}”.` : `${h} dihapus dari set “${deck.title}”.`);
      draw();
    }));
    d.querySelector('#sp-new').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = d.querySelector('#sp-name').value.trim();
      if (!name) { d.querySelector('#sp-name').focus(); return; }
      const deck = makeDeck(name, []);
      S.decks.push(deck);
      keepIn(deck, h, p, m, true);
      changed = true;
      save();
      toast(`Set “${name}” dibuat; ${h} disimpan di sana.`);
      draw();
    });
    d.querySelector('#sp-done').addEventListener('click', () => d.close());
  };
  draw();
  d.addEventListener('close', () => {
    d.remove();
    if (!changed) return;
    const on = isKept(h);
    $$('[data-keep]').filter((x) => x.dataset.keep === h && x.classList.contains('keep')).forEach((x) => {
      x.setAttribute('aria-pressed', on);
      x.innerHTML = icon(on ? 'check' : 'plus');
      x.title = on ? 'Tersimpan sebagai kartu' : 'Simpan sebagai kartu';
      x.setAttribute('aria-label', keepLabel(h, on));
    });
    wordsChanged();
    if (location.hash.startsWith('#word/')) dictReady.then(() => redraw());
  });
  // A tap on the dimmed backdrop closes the menu.
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  document.body.append(d);
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}
app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-keep]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  keepMenu(b.dataset.keep, b.dataset.kp, b.dataset.km);
});

/* The full dictionary (CC-CIDICT, about 125,000 words, Indonesian meanings) for Cari and the word
   page: web/kamus.txt, loaded the first time it is needed (about 4 MB compressed). */
let CED = null; let CEDIX = null; let cedLoading = null; let cedFail = false;
// The main Mandarin words for common Indonesian ones, and everyday spellings (nggak: tidak): a small file, so
// the search has it before the dictionary.
let LEAD = null; let leadLoading = null;
function loadLead() {
  leadLoading ||= fetch('utama.txt').then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
    .then((t) => { LEAD = parseLead(t); })
    .catch(() => { leadLoading = null; });
  return leadLoading;
}
function loadCedict() {
  cedLoading ||= fetch('kamus.txt').then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then((b) => idleRun(readCedict(new Uint8Array(b)), 60))
    .then(({ list, index }) => { CED = list; CEDIX = index; cedFail = false; })
    .catch(() => { cedLoading = null; cedFail = true; });
  return cedLoading;
}
// English words and the entries they stand for (web/inggris.txt, about 1.3 MB compressed): what is typed in English is
// found too, shown with its Indonesian meaning. Loaded after the dictionary.
let ENG = ''; let engLoading = null;
function loadEnglish() {
  engLoading ||= fetch('inggris.txt').then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
    .then((t) => { ENG = t; })
    .catch(() => { engLoading = null; });
  return engLoading;
}
/** What stands where words of the dictionary would be until it is there: `wait`, or that it could not be loaded (the web version, offline). */
const cedNote = (wait) => (cedFail ? 'Kamus lengkap belum bisa dimuat. Periksa koneksi internet.' : wait);

/* ---------- bacaan (graded readers) ---------- */

// web/readings.json is built by scripts/readings.py: each sentence carries its words with pinyin.
let READINGS = null;
const loads = {}; // file → its data on the way, so that what is loaded ahead of time and then asked for is loaded once
const loadOnce = (file) => loads[file] ||= fetch(file).then((r) => (r.ok ? r.json() : null)).catch(() => null).finally(() => { delete loads[file]; });
/** The stories, or none when they cannot be loaded (tried again the next time). */
async function loadReadings() {
  READINGS ||= await loadOnce('readings.json');
  return READINGS || [];
}
const myReads = () => S.myReads || (S.myReads = []);
const readLog = () => S.reads || (S.reads = {});
/** An own text gets the same shape as a built one; pinyin comes from the dictionary (first reading). */
function ownPassage(o) {
  const words = (zh) => cutWords(zh).map((x) => [x.text, x.word ? rowsOf(x.text)[0][0].split('/')[0] : '']);
  const tr = String(o.tr || '').split(/\n\s*\n|\n/).map((x) => x.trim()).filter(Boolean);
  const ps = String(o.text).split(/\n+/).map((x) => x.trim()).filter(Boolean).map((p, k) => [[p, words(p), k === 0 ? tr.join('\n') : '']]);
  return { id: o.id, own: true, t: o.t, ti: '', lv: 0, gl: {}, ps, q: [], n: hanCount(o.text) };
}

/** The number of the text of story `p` that has its sentence `at`. */
const storyText = (p, at) => storySentences(p)[at].text;
/** A story of a chapter says which: "Bab 3: Keluarga". Its topic is shown unless its title says the same. */
const babNo = (p) => Number(p.bt.match(/\d+/)[0]);
const babTopic = (p) => { const t = p.bt?.replace(/^[^:]*: /, ''); return !t || t.toLowerCase() === p.ti.toLowerCase() ? '' : `${esc(t)} · `; };
function readListView(_, raw) {
  const tab = raw === 'saya' ? raw : Number(raw) || Number(S.set.readLv) || 1;
  const own = tab === 'saya';
  app.innerHTML = `${own ? top('Bacaan saya', { back: `#read/${Number(S.set.readLv) || 1}` }) : top('Bacaan', { back: '', kicker: 'HSK 3.0 tingkat 1–6, per bab', act: 'baca' })}
  <div class="page">${own ? '' : `<div class="tools levels tabs six" role="navigation" aria-label="Tingkat">${levelChips(tab, 'read')}</div>`}<div id="rlist"><p class="muted wait">Memuat bacaan…</p></div></div>
  ${own && myReads().length ? `<a class="fab" href="#readnew">${icon('plus')} Tambah bacaan</a>` : ''}`;
  if (tab !== 'saya') { S.set.readLv = tab; save(); }
  const item = (p, num) => {
    const log = readLog()[p.id];
    const status = log ? `<span class="tag ok">${p.q.length ? `Selesai · ${esc(log.score)}/${esc(log.n)} benar` : 'Sudah dibaca'}</span>` : '';
    return `<a class="rcard${num ? ' num' : ''}${log ? ' done' : ''}" href="#readp/${esc(p.id)}">${num ? `<span class="rno" aria-hidden="true">${log ? icon('check') : num}</span>` : ''}<span class="rbody"><span class="rt hz">${esc(zh(p.t))}</span>${p.ti ? `<span class="ri">${mixHz(p.ti)}</span>` : ''}
      <span class="meta">${babTopic(p)}${p.n} hanzi${p.q.length && !log ? ` · ${p.q.length} soal` : ''} ${status}</span></span></a>`;
  };
  if (tab === 'saya') {
    const list = myReads().map((o) => item({ ...o, n: hanCount(o.text), q: [] }));
    $('#rlist').innerHTML = `<p class="muted intro">Ketik atau tempelkan teks Mandarin, misalnya bacaan dari buku pelajaran, lalu ketuk setiap kata untuk melihat artinya. Hanya Anda yang dapat melihat teks ini.</p>
      ${list.length ? `<div class="rlist">${list.join('')}</div>` : `<div class="empty"><p>Belum ada bacaan sendiri.</p>${NATIVE ? '<p class="muted">Teks Mandarin dari aplikasi lain juga bisa ditambahkan: pilih Bagikan, lalu Xiaoka.</p>' : ''}<a class="btn primary" href="#readnew">${icon('plus')} Tambah bacaan</a></div>`}`;
    return undefined;
  }
  return loadReadings().then((all) => {
    if (!$('#rlist')) return;
    const list = all.filter((p) => p.lv === tab && !p.bab);
    const babs = all.filter((p) => p.lv === tab && p.bab).sort((a, b) => a.id.localeCompare(b.id));
    const logs = readLog();
    const doneN = babs.filter((p) => logs[p.id]).length;
    // Continue from the chapter after the last one read; otherwise start at chapter 1.
    const lastK = babs.reduce((k, p, i) => (logs[p.id] && (k < 0 || logs[p.id].at > logs[babs[k].id].at) ? i : k), -1);
    const nextBab = babs[lastK + 1] || (lastK < 0 ? babs[0] : null);
    const cont = nextBab ? `<a class="mockcta" href="#readp/${esc(nextBab.id)}">${icon('read')}<span><b>${lastK < 0 ? 'Mulai membaca' : 'Lanjutkan'}: <span class="hz">${esc(zh(nextBab.t))}</span></b><small>${esc(nextBab.bt)} · ${nextBab.n} hanzi</small></span>${icon('right')}</a>` : '';
    $('#rlist').innerHTML = `${babs.length ? `${cont}<div class="rprog"><div class="bar-p"><i style="width:${Math.round((doneN / babs.length) * 100)}%"></i></div><span class="muted">${doneN} dari ${babs.length} bab sudah dibaca</span></div>` : ''}
      <details class="rhelp"><summary>Tentang bacaan HSK ${tab}</summary><p class="muted">Teks ini ditulis khusus untuk aplikasi ini dengan kosakata HSK ${tab === 1 ? '1' : `1–${tab}`}. ${babs.length ? `Cerita per bab bersambung, dan setiap bab membahas satu topik dari silabus HSK 3.0, dengan urutan yang sama seperti di Belajar per bab. ` : ''}Nama orang dan kata di atas level ini dicantumkan di bagian Kosakata. Ketuk kata mana pun untuk melihat arti dan mendengarkan pelafalannya.</p></details>
      <h2 class="sec">Cerita per bab${babs.length ? ` <small class="muted">${babs.length}</small>` : ''}<a class="btn sm" href="#read/saya">Bacaan saya</a></h2>
      ${babs.length ? `<div class="rlist">${babs.map((p) => item(p, babNo(p))).join('')}</div>` : '<p class="muted">Bacaan belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.</p>'}
      ${list.length ? `<h2 class="sec" style="margin-top:24px">Bacaan tambahan</h2><div class="rlist">${list.map((p) => item(p)).join('')}</div>` : ''}`;
  });
}

/* ---------- text shared from another app ---------- */
let SHARED = null; // { text, title } waiting for the reading editor
/** A word or short phrase opens Cari Kata; longer text opens Tambah bacaan, filled in. */
async function openShared(raw, subject) {
  const sh = cleanShared(raw, subject);
  const kind = shareKind(sh.text);
  if (kind === 'none') { toast('Teks yang dibagikan tidak berisi hanzi.'); return; }
  await Promise.all([dictReady, loadTrad()]);
  const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
  if (kind === 'word') { pendingQuery = simplified(sh.text); go('#search'); return; }
  SHARED = { text: sh.text, title: sh.title };
  go('#readnew');
}
/** Android "Bagikan" (KartuShare plugin) and the installed web app's share target (?text=…). */
function takeShared() {
  const q = new URLSearchParams(location.search);
  if (q.has('text') || q.has('title') || q.has('url')) {
    const text = [q.get('text'), q.get('url')].filter(Boolean).join('\n');
    history.replaceState(null, '', location.pathname + location.hash);
    openShared(text, q.get('title') || '');
  }
  const P = Plugins.KartuShare;
  if (!NATIVE || !P) return;
  const take = () => P.take().then((r) => { if (r?.text) openShared(r.text, r.subject || ''); }).catch(() => {});
  P.addListener('shared', take);
  take();
}

// A stroke that starts near the side of the screen can be taken by the phone for its Back gesture. The page
// then sees the touch broken off, and a Back when the finger is lifted. Such a piece of a stroke does not
// count, and that Back is not meant: androidBack() leaves the pad open.
let strokeCut = 0;
addEventListener('pointerdown', () => { strokeCut = 0; }, true);
addEventListener('pointercancel', (e) => {
  if (!e.target.closest?.('.tzg.writer, .hw-pad')) return;
  strokeCut = Date.now();
  document.dispatchEvent(new Event('touchend')); // Per goresan: hanzi-writer would go on with the broken stroke at the next touch
}, true);

/**
 * Android's back button or gesture does what the screen's own back does: close an open menu or
 * word popup, step back in the welcome screens, follow the header's ← or ✕, go home from a tab, and
 * only on the home screen leave the app. Without this, Android closed the app on every back.
 */
function androidBack() {
  const cut = Date.now() - strokeCut < 3000; strokeCut = 0;
  if (cut) return 'stroke';
  const d = [...document.querySelectorAll('dialog[open]')].pop();
  if (d) { if (d.id === 'sheet') leaveSheet(); else d.close(); return 'dialog'; }
  if (document.getElementById('wpop')) { closeWord(); return 'popup'; }
  if (document.body.classList.contains('hwdock')) { document.getElementById('hw-toggle')?.click(); return 'pad'; }
  const own = app.querySelector('#ob-back') || app.querySelector('header.top .bar > a.icon[aria-label="Kembali"], header.top .bar > a.icon[aria-label="Tutup"]');
  if (own) { own.click(); return 'back'; }
  if (S.welcome) return 'exit';
  if (!/^#?\/?(home)?$/.test(location.hash)) { location.hash = '#'; return 'home'; }
  return 'exit';
}
function listenBack() {
  const A = Plugins.App;
  if (!NATIVE || !A) return;
  A.addListener('backButton', () => { if (androidBack() === 'exit') A.exitApp(); });
}

function readNewView() {
  app.innerHTML = `${top('Tambah bacaan', { back: '#read/saya' })}
  <div class="page stack">
    <div class="field"><label for="rt">Judul</label><input type="text" id="rt" maxlength="80" placeholder="mis. Pelajaran 3: 我的一天"></div>
    <div class="field"><label for="rx">Teks bahasa Mandarin</label><textarea id="rx" class="hz-in" rows="8" placeholder="Satu paragraf per baris."></textarea></div>
    <div class="field"><label for="rr">Terjemahan (opsional)</label><textarea id="rr" rows="5" placeholder="Terjemahan bahasa Indonesia, jika ada."></textarea></div>
    <p class="muted" style="font-size:14px">Pinyin otomatis dari kamus; hanzi berbacaan ganda (得, 长, 行) bisa keliru.</p>
    <button type="button" class="btn primary wide" id="rsave">Simpan bacaan</button>
  </div>`;
  const fields = ['rt', 'rx', 'rr'];
  const draft = guardForm(() => fields.map((f) => $(`#${f}`)?.value));
  if (SHARED) {
    if (draft) guard.keep = guard.drop = () => {}; // an older text not saved yet stays for the next time
    $('#rt').value = SHARED.title;
    $('#rx').value = SHARED.text;
    $('#rx').insertAdjacentHTML('afterend', '<p class="help" id="rshared">Teks dari aplikasi lain. Periksa dan rapikan dulu bila perlu, lalu simpan.</p>');
    SHARED = null;
  } else if (draft) { fields.forEach((f, k) => { $(`#${f}`).value = draft[k]; }); toast('Draf yang belum disimpan dibuka kembali.'); }
  loadTrad(); // traditional text is read with the simplified dictionary
  $('#rsave').addEventListener('click', async () => {
    await Promise.all([dictReady, loadTrad()]);
    const text = simplified($('#rx').value.trim());
    if (!hanCount(text)) { toast('Teks belum berisi hanzi.'); return; }
    const id = `u-${Date.now().toString(36)}`;
    myReads().unshift({ id, t: simplified($('#rt').value.trim()) || [...text].slice(0, 12).join(''), text, tr: $('#rr').value.trim(), at: Date.now() });
    save();
    formSaved();
    location.replace(`#readp/${id}`);
  });
}

function readView(_, rawId) {
  const id = decodeURIComponent(rawId || '');
  app.innerHTML = `${top('Bacaan', { back: '#read' })}<div class="page"><p class="muted wait">Memuat bacaan…</p></div>`;
  return Promise.all([loadReadings(), dictReady]).then(([all]) => {
    if (location.hash !== `#readp/${rawId}`) return;
    const own = myReads().find((o) => o.id === id);
    const p = own ? ownPassage(own) : all.find((x) => x.id === id);
    if (!p) { location.replace('#read'); return; }
    // Glossary words (names, words above the level) join the tap-a-word dictionary.
    glossary(p.gl);
    readyVoices(p.id);
    renderRead(p, all);
  });
}

/**
 * The words of a text to read and tap, with pinyin above them. Punctuation sticks to its word, so a line
 * never starts with "，" or ends with "“". `keys` are the numbers of the words to mark; `tint` colours the pinyin too.
 */
function readWords(toks, { showPy = S.set.readPy !== false, keys = [], tint = false } = {}) {
  const out = []; let lead = '';
  toks.forEach(([w, pin], k) => {
    if (pin && isHan(w)) {
      const inner = hz({ h: w, p: pin });
      const b = `<button type="button" class="w" data-w="${esc(w)}" data-p="${esc(pin)}">${showPy ? `<ruby>${inner}<rt><span>${tint ? py(pin) : esc(pin)}</span></rt></ruby>` : inner}</button>`;
      out.push(lead + (keys.includes(k) ? `<mark class="gk">${b}</mark>` : b)); lead = '';
      return;
    }
    const close = w.match(/^[，。！？：；、”’）》…—.,!?:;)\s]+/u)?.[0] || '';
    if (close && out.length) out[out.length - 1] += esc(close);
    const rest = w.slice(close.length);
    if (rest) lead += esc(rest);
  });
  if (lead) out.push(lead);
  return out.map((g) => `<span class="wg">${g}</span>`).join('');
}

/**
 * The height a paragraph stands in with until it is scrolled near and laid out (content-visibility in style.css):
 * within a tenth of the real one. The real heights of the story left last are kept, so that going back to it
 * (from a word page) lands on the same line.
 */
const paraHeight = (para) => Math.ceil((para.reduce((n, s) => n + s[0].length, 0) * 27 + 42) / (Math.min(720, innerWidth) - 32)) * (S.set.readPy !== false ? 51.5 : 45.5);
let lastRead = { of: '', heights: [] };
/** The same for a word under the text whose meaning takes more than one line; the others are as high as style.css says. (The label's edges are as wide as [ ].) */
let pen = null;
const rowHeight = (text) => {
  if (!pen) { pen = document.createElement('canvas').getContext('2d'); pen.font = '15px "Noto Sans"'; }
  const lines = Math.ceil(pen.measureText(text).width / (Math.min(720, innerWidth) - 110)); const h = 30 + 22.5 * lines;
  return lines > 1 ? ` style="contain-intrinsic-size:${h}px;contain-intrinsic-size:auto ${h}px"` : '';
};

function renderRead(p, all) {
  const lvAll = all.filter((x) => x.lv === p.lv);
  const order = [...lvAll.filter((x) => x.bab).sort((a, b) => a.id.localeCompare(b.id)), ...lvAll.filter((x) => !x.bab)];
  const next = p.own ? null : order[order.findIndex((x) => x.id === p.id) + 1] || all.find((x) => x.lv === p.lv + 1 && x.bab) || all.find((x) => x.lv === p.lv + 1);
  const qs = p.q.map((q) => ({ ...q, order: shuffle(q.o.map((_, k) => k)) }));
  const answers = [];
  // Words of this passage's own level, plus its glossary: the "new words" of the text.
  const vocab = () => {
    const level = new Map(p.own ? [] : levelWords(WORDS, p.lv).map((w) => [w.h, w]));
    const seen = new Map();
    p.ps.flat().forEach((s) => s[1].forEach(([w, pin]) => {
      if (!pin || seen.has(w)) return;
      if (p.gl[w]) { seen.set(w, [p.gl[w][0], p.gl[w][1], true]); return; }
      const hit = level.get(w);
      if (hit) seen.set(w, [hit.p, hit.m, false]);
    }));
    return [...seen.entries()];
  };
  const v = vocab();
  // A story made of several texts: which paragraph begins one, and who says each paragraph of a dialogue.
  const heads = new Map(); const by = []; let asked = -1;
  p.tx?.forEach((x) => { heads.set(by.length, x); by.push(...Array.from({ length: x.p }, (_, k) => x.by?.[k] || '')); });
  const headOf = (x) => `<h2 class="tno"><span class="cno" aria-hidden="true">${p.tx.indexOf(x) + 1}</span><span><span class="hz">${esc(zh(x.t))}</span><small>${esc(x.ti)}</small></span></h2><p class="tsit">${esc(x.s)}</p>`;
  /** The heading above the first question about each text. */
  const about = (q) => { const k = q.at === undefined ? -1 : storyText(p, q.at); if (k === asked) return ''; asked = k; return `<p class="qof">Teks ${k + 1} · <span class="hz">${esc(zh(p.tx[k].t))}</span></p>`; };
  const look = () => [p.id, innerWidth, S.set.readPy !== false].join(' ');
  let heights = lastRead.of === look() ? lastRead.heights : [];
  cleanup = () => { lastRead = { of: look(), heights: $$('.rtext .rp').map((el) => el.offsetHeight - 12) }; }; // without its padding
  const draw = () => {
    const tr = S.set.readTr === true;
    const room = (para, k) => { const h = heights[k] || paraHeight(para); return `contain-intrinsic-size:${h}px;contain-intrinsic-size:auto ${h}px`; };
    asked = -1;
    const text = p.ps.map((para, k) => `${heads.has(k) ? headOf(heads.get(k)) : ''}<p class="rp" style="${room(para, k)}">${by[k] ? `<b class="by">${esc(zh(by[k]))}</b>` : ''}${para.map((s) => `<span class="rs">${readWords(s[1])}</span>`).join('')}${sayBtn(para.map((s) => s[0]).join(''), 'icon plain rsay', '', by[k] ? { voice: p.by[by[k]][1], rec: recOf(p.id, by[k]) } : !p.own && { rec: toldOf(p.id, k) })}</p>${tr && para.some((s) => s[2]) ? `<p class="rtr">${esc(para.map((s) => s[2]).filter(Boolean).join(' '))}</p>` : ''}`).join('');
    heights = [];
    const log = readLog()[p.id];
    app.innerHTML = `${top(p.t, { back: p.own ? '#read/saya' : `#read/${p.lv}`, kicker: p.own ? 'Bacaan saya' : p.bab ? `HSK ${p.lv} · ${p.bt.replace(/:.*/, '')} · ${p.ti}` : `HSK ${p.lv} · ${p.ti}` })}
    <div class="page read">
      <div class="tools"><button type="button" class="chip" id="rpy" aria-pressed="${S.set.readPy !== false}">Pinyin</button>
        <button type="button" class="chip" id="rtrb" aria-pressed="${tr}">Terjemahan</button>
        <a class="chip" id="rplay" href="#dengarp/${esc(p.id)}">${icon('ear')} Dengarkan</a>
        ${p.own ? '' : `<a class="chip" href="#susun/${esc(p.id)}">${icon('swap')} Susun kalimat</a>`}</div>
      <article class="rtext hz" lang="zh-CN">${text}</article>
      ${v.length ? `<div class="sec"><h2>Kosakata</h2><ul class="terms">${v.map(([h, [pin, m, g]]) => `<li${rowHeight(g ? `${m} [glosarium]` : m)}><a class="wrow" href="${wordHref(h)}"><span class="h">${hz({ h, p: pin })}</span><span class="p">${py(pin)}</span><div class="m">${esc(m)}${g ? ' <span class="tag">glosarium</span>' : ''}</div></a><div class="row">${sayBtn(h, undefined, pin)}</div></li>`).join('')}</ul>
        <button type="button" class="btn wide" id="rdeck" style="margin-top:12px">${icon('cards')} Buat set kartu dari kosakata ini</button></div>` : ''}
      ${qs.length ? `<div class="sec"><h2>Pertanyaan pemahaman</h2>${qs.map((q, k) => `${about(q)}<fieldset class="rq" data-k="${k}"><legend>${k + 1}. ${esc(q.q)}</legend>
        <div class="opts">${q.order.map((o) => `<button type="button" class="opt" data-o="${o}">${esc(q.o[o])}</button>`).join('')}</div></fieldset>`).join('')}
        <div id="rres" class="rres" aria-live="polite">${log ? `<p class="muted">Hasil terakhir: ${esc(log.score)} dari ${esc(log.n)} benar.</p>` : ''}</div></div>`
        : `<div class="sec"><button type="button" class="btn ${log ? '' : 'primary'} wide" id="rdone">${log ? 'Sudah ditandai selesai dibaca' : 'Tandai selesai dibaca'}</button></div>`}
      ${next ? `<a class="btn wide" href="#readp/${esc(next.id)}" style="margin-top:14px"><span>Berikutnya: <span class="hz">${esc(zh(next.t))}</span></span> ${icon('right')}</a>` : ''}
      ${p.own ? `<div class="sec"><button type="button" class="btn danger wide" id="rdel">Hapus bacaan ini</button></div>` : ''}
    </div>`;
    $('#rpy').addEventListener('click', () => { S.set.readPy = S.set.readPy === false; save(); draw(); });
    $('#rtrb').addEventListener('click', () => { S.set.readTr = !tr; save(); draw(); });
    $('#rdone')?.addEventListener('click', () => { readLog()[p.id] = { at: Date.now(), score: 0, n: 0 }; studied(); save(); draw(); toast('Bacaan ditandai selesai.'); });
    $('#rdel')?.addEventListener('click', async () => {
      if (!(await ask('Hapus bacaan ini dari perangkat?'))) return;
      S.myReads = myReads().filter((o) => o.id !== p.id); delete readLog()[p.id]; S.tomb[`read:${p.id}`] = Date.now(); save(); location.replace('#read/saya');
    });
    $('#rdeck')?.addEventListener('click', () => {
      const cards = v.map(([h, [pin, m]]) => makeCard({ h, p: pin, m }));
      const deck = makeDeck(`Bacaan: ${p.t}`, cards, { desc: p.own ? 'Kosakata dari bacaan sendiri.' : `Kosakata bacaan HSK ${p.lv}: ${p.ti}.` });
      S.decks.unshift(deck); save(); wordsChanged();
      toast(`Set "${deck.title}" dibuat dengan ${cards.length} kartu.`);
      location.hash = `#deck/${deck.id}`;
    });
    $$('.rq').forEach((f) => f.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
      const k = Number(f.dataset.k);
      if (answers[k] !== undefined) return;
      const pick = Number(b.dataset.o);
      answers[k] = pick === qs[k].a;
      f.querySelectorAll('.opt').forEach((x) => { x.disabled = true; if (Number(x.dataset.o) === qs[k].a) x.classList.add('right'); });
      if (!answers[k]) b.classList.add('wrong');
      if (answers.filter((x) => x !== undefined).length === qs.length) {
        const score = answers.filter(Boolean).length;
        readLog()[p.id] = { at: Date.now(), score, n: qs.length };
        studied(score, qs.length); save();
        $('#rres').innerHTML = scoreHtml(`${score}/${qs.length}`, score === qs.length ? 'Semua jawaban benar!' : 'Bacaan selesai', score === qs.length ? 'Pemahaman Anda sangat baik.' : 'Baca kembali bagian yang terlewat, lalu coba lagi kapan saja.', (score / qs.length) * 100, { cls: 'small' });
      }
    })));
  };
  draw();
}

/* ---------- tata bahasa ---------- */

// web/grammar.json is built by scripts/grammar.py: points per level, each with patterns, an
// explanation, and examples whose key words the quiz blanks out; plus the official list of items.
let GRAMMAR = null;
async function loadGrammar() {
  GRAMMAR ||= await loadOnce('grammar.json');
  return GRAMMAR;
}
const gramLog = () => S.grams || (S.grams = {});
const gramLv = (raw) => Math.min(6, Math.max(1, Number(raw) || S.set.gramLv || 1));
/** Text with hanzi runs set in the hanzi font (explanations mix Indonesian and hanzi). */
const mixHz = (t) => esc(t).replace(/…*[\p{Script=Han}＋][\p{Script=Han}…＋]*/gu, (m) => `<span class="hz" lang="zh-CN">${zh(m)}</span>`);
/** An example: tappable words with pinyin, the key words marked. */
const gramEx = ([, words, , keys]) => readWords(words, { keys });
const gramGlossary = (pts) => pts.forEach((p) => glossary(p.gl));

function gramListView(_, raw) {
  const lv = gramLv(raw);
  if (S.set.gramLv !== lv) { S.set.gramLv = lv; saveQuiet(); }
  app.innerHTML = `${top('Tata bahasa', { kicker: 'Pola kalimat per tingkat HSK' })}
  <div class="page"><div class="tools levels tabs six" role="navigation" aria-label="Tingkat">${levelChips(lv, 'tb')}</div><div id="glist"><p class="muted wait">Memuat tata bahasa…</p></div></div>`;
  return loadGrammar().then((g) => {
    if (!$('#glist')) return;
    const pts = g ? g.pts.filter((p) => p.lv === lv) : [];
    if (!pts.length) { $('#glist').innerHTML = `<p class="muted">${g ? `Tata bahasa HSK ${lv} sedang disiapkan.` : 'Tata bahasa belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.'}</p>`; return; }
    const log = gramLog();
    const seen = pts.filter((p) => log[p.id]).length;
    const q = log[`q${lv}`];
    const syl = g.syl[lv] || [];
    const owner = (i) => pts.find((p) => p.ref.includes(i));
    // In the order of the chapters (scripts/grammar.py); after them the points no chapter of this level shows.
    const own = (p) => p.b.filter(([ch]) => ch.startsWith(`hsk${lv}-`)).map(([, n]) => n);
    const rows = (list, from) => `<div class="rlist">${list.map((p, k) => `<a class="rcard num${log[p.id] ? ' done' : ''}" href="#tbp/${esc(p.id)}"><span class="rno" aria-hidden="true">${log[p.id] ? icon('check') : from + k + 1}</span><span class="rbody"><span class="rt hz">${esc(zh(p.t))}</span><span class="ri">${mixHz(p.ti)}</span>${own(p).length ? `<span class="meta">Bab ${own(p).join(' · ')}</span>` : ''}</span></a>`).join('')}</div>`;
    const inside = pts.filter((p) => own(p).length); const rest = pts.slice(inside.length);
    $('#glist').innerHTML = `<a class="mockcta" href="#tbq/${lv}">${icon('test')}<span><b>Latihan tata bahasa HSK ${lv}</b><small>Isi bagian kalimat yang kosong · ${QUIZ_SIZE} soal${q ? ` · nilai terbaik ${esc(q.best)}/${esc(q.n)}` : ''}</small></span>${icon('right')}</a>
      <div class="rprog"><div class="bar-p"><i style="width:${Math.round((seen / pts.length) * 100)}%"></i></div><span class="muted">${seen} dari ${pts.length} pola sudah dibuka</span></div>
      ${rows(inside, 0)}${rest.length ? `<h2 class="sub">Di luar bab</h2>${rows(rest, inside.length)}` : ''}
      <details class="rhelp gsyl"><summary>Daftar resmi tata bahasa HSK ${lv} (${syl.length} butir)</summary>
        <p class="muted">Butir tata bahasa tingkat ${lv} menurut silabus HSK 3.0 (新版HSK考试大纲, 2025). Ketuk butir untuk membuka pola yang membahasnya. Penjelasan dan contohnya ditulis sendiri untuk aplikasi ini.</p>
        <ul>${syl.map(([cat, name, sub, content], i) => { const p = owner(i); const label = [cat, name, sub].filter(Boolean).join(' · '); return `<li>${p ? `<a href="#tbp/${esc(p.id)}">` : ''}<span class="gsl">${esc(label)}</span>${content ? `<span class="hz" lang="zh-CN">${esc(content)}</span>` : ''}${p ? '</a>' : ''}</li>`; }).join('')}</ul></details>`;
  });
}

function gramPointView(_, rawId) {
  const id = decodeURIComponent(rawId || '');
  app.innerHTML = `${top('Tata bahasa', { back: '#tb' })}<div class="page"><p class="muted wait">Memuat…</p></div>`;
  return Promise.all([loadGrammar(), dictReady]).then(([g]) => {
    if (location.hash !== `#tbp/${rawId}`) return;
    const p = g?.pts.find((x) => x.id === id);
    if (!p) { location.replace('#tb'); return; }
    gramGlossary([p]);
    readyPacks([p.id]);
    const lvPts = g.pts.filter((x) => x.lv === p.lv);
    const k = lvPts.indexOf(p);
    const prev = lvPts[k - 1]; const next = lvPts[k + 1];
    if (!gramLog()[p.id]) { gramLog()[p.id] = { at: Date.now() }; save(); }
    const syl = g.syl[p.lv] || [];
    const draw = () => {
      app.innerHTML = `${top(p.t, { back: `#tb/${p.lv}`, kicker: `HSK ${p.lv} · Tata bahasa ${k + 1} dari ${lvPts.length}` })}
      <div class="page read gram">
        <h2 class="gti">${mixHz(p.ti)}</h2>
        <div class="gpat">${p.pat.map((x) => `<div>${mixHz(x)}</div>`).join('')}</div>
        <div class="gnote">${p.note.map((x) => `<p>${mixHz(x)}</p>`).join('')}</div>
        ${p.b.length ? `<div class="tools more">${p.b.map(([ch, n]) => `<a class="chip" href="#bab/${esc(ch)}">${icon('path')} ${ch[3] === String(p.lv) ? '' : `HSK ${ch[3]} `}Bab ${n}</a>`).join('')}</div>` : ''}
        <div class="sec"><h2>Contoh <button type="button" class="chip" id="gpy" aria-pressed="${S.set.readPy !== false}">Pinyin</button></h2>
          <ul class="gex">${p.ex.map((ex) => `<li><div class="rtext hz" lang="zh-CN">${gramEx(ex)}</div><div class="m">${esc(ex[2])}</div>${sentBtn({ zh: ex[0], words: ex[1], rec: exampleOf(p.id) })}</li>`).join('')}</ul></div>
        ${Object.keys(p.gl).length ? `<div class="sec"><h2>Kosakata tambahan</h2><ul class="terms">${Object.entries(p.gl).map(([h, [pin, m]]) => `<li><a class="wrow" href="${wordHref(h)}"><span class="h">${hz({ h, p: pin })}</span><span class="p">${py(pin)}</span><div class="m">${esc(m)}</div></a><div class="row">${sayBtn(h, undefined, pin)}</div></li>`).join('')}</ul></div>` : ''}
        ${p.ref.length ? `<details class="rhelp gsyl"><summary>Butir resmi HSK 3.0 yang dibahas (${p.ref.length})</summary><ul>${p.ref.map((i) => syl[i]).filter(Boolean).map(([cat, name, sub, content]) => `<li><span class="gsl">${esc([cat, name, sub].filter(Boolean).join(' · '))}</span>${content ? `<span class="hz" lang="zh-CN">${esc(content)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
        <div class="row gnav">${prev ? `<a class="btn" href="#tbp/${esc(prev.id)}">${icon('left')} <span class="hz">${esc(zh(prev.t))}</span></a>` : ''}${next ? `<a class="btn" href="#tbp/${esc(next.id)}"><span class="hz">${esc(zh(next.t))}</span> ${icon('right')}</a>` : `<a class="btn primary" href="#tbq/${p.lv}">Latihan HSK ${p.lv} ${icon('right')}</a>`}</div>
      </div>`;
      $('#gpy').addEventListener('click', () => { S.set.readPy = S.set.readPy === false; save(); draw(); });
    };
    draw();
  });
}

/** Words as hanzi with the pinyin above them. */
/** A mark of punctuation, after which the line may be broken: between it and a <ruby> Chrome does not do so by itself. */
const markOf = (w) => (/[，、；。！？]$/.test(w) ? `${esc(w)}<wbr>` : esc(w));
const rubyOf = (words) => words.map(([w, p], k) => {
  const long = (n) => words[n] && isWord(words[n]) && [...words[n][0]].length > 3;
  if (!isWord([w])) return long(k - 1) ? '' : markOf(w);
  const one = `<ruby${zh(w, p) === w ? '' : ` data-z="${esc(w)}"`}>${esc(zh(w, p))}<rt><span>${esc(p)}</span></rt></ruby>`;
  // Chrome lets a long word (国家博物馆) run past the end of its line: it goes to the next one in a box of its own, with the mark behind it.
  return long(k) ? `<span class="rl">${one}${words[k + 1] && !isWord(words[k + 1]) ? esc(words[k + 1][0]) : ''}</span>` : one;
}).join('');
/** An example with a gap for each run of its key words; `filled`: with the answer in them (太…了 fills two). */
const gapHtml = (ex, filled = false) => {
  let html = ''; let run = [];
  for (const w of [...gapWords(ex), { gap: null }]) {
    if (!w.gap && w.gap !== null) { run.push(w); continue; }
    html += rubyOf(run); run = [];
    if (w.gap) html += `<span class="gap${filled ? ' full' : ''}">${filled ? rubyOf(w.gap) : '＿＿'}</span>`;
  }
  return html;
};
/** The question of an example: its sentence with the gap, or only the meaning when the order of the words is asked. */
const gapPrompt = (ex, filled = false) => `<div class="prompt gramq">${isOrder(ex) ? `<span class="label">Mana kalimat yang benar?</span><p class="trq big">${esc(ex[2])}</p>`
  : `<span class="label">Isi bagian yang kosong</span><p class="sent hz gq" lang="zh-CN">${gapHtml(ex, filled)}</p><p class="trq">${esc(ex[2])}</p>`}</div>`;
/** Class of the options: whole sentences and long patterns below each other, short ones two by two. */
const optsClass = (opts) => (isShort(opts) ? 'two' : 'one');

function gramQuizView(_, raw) {
  const lv = gramLv(raw);
  app.innerHTML = `${top('Latihan tata bahasa', { kicker: `HSK ${lv}`, back: `#tb/${lv}` })}<div class="page study"><div id="stage"><p class="muted wait">Memuat soal…</p></div></div>`;
  return Promise.all([loadGrammar(), dictReady]).then(([g]) => {
    if (location.hash !== `#tbq/${raw}`) return;
    const pts = g ? g.pts.filter((p) => p.lv === lv) : [];
    if (!pts.length) { $('#stage').innerHTML = `<p class="muted">${g ? `Tata bahasa HSK ${lv} sedang disiapkan.` : 'Soal belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.'}</p>`; return; }
    gramGlossary(pts);
    let qs = []; let i = 0; let results = [];
    const start = (only) => { qs = buildQuiz(g.pts, lv, QUIZ_SIZE, Math.random, only && only.map((s) => s.q)); readyPacks(qs.map((q) => q.p.id)); i = 0; results = []; ask1(); };
    const finish = () => {
      const right = results.filter((r) => r.ok).length;
      const old = gramLog()[`q${lv}`];
      gramLog()[`q${lv}`] = { at: Date.now(), last: right, n: qs.length, best: Math.max(right, old?.best || 0) };
      save();
      sentDone(results, start, `#tb/${lv}`);
    };
    const ask1 = () => {
      if (i >= qs.length) { finish(); return; }
      const q = qs[i];
      const s = { zh: q.ex[0], words: q.ex[1], tr: q.ex[2], rec: exampleOf(q.p.id), q };
      let picked = null;
      const draw = () => {
        const right = results.filter((r) => r.ok).length;
        $('#stage').innerHTML = `${drillHead(i, qs.length, right)}<div class="q">${gapPrompt(q.ex, picked !== null)}
          <div class="opts ${optsClass(q.opts)}">${q.opts.map((o, k) => `<button type="button" class="opt${picked !== null && k === q.a ? ' right' : ''}${picked === k && k !== q.a ? ' wrong' : ''}" data-k="${k}" ${picked !== null ? 'disabled' : ''}><kbd>${k + 1}</kbd>${sentHtml(o)}</button>`).join('')}</div>
          <div id="fb">${picked !== null ? `<div class="feedback ${picked === q.a ? 'ok' : 'bad'}">${picked === q.a ? 'Benar!' : 'Belum tepat.'}</div>${sentAnswer(s)}
            <p class="gfrom">Pola: <a href="#tbp/${esc(q.p.id)}"><span class="hz">${esc(zh(q.p.t))}</span> · ${mixHz(q.p.ti)}</a></p>
            <div class="row" style="margin-top:10px"><button type="button" class="btn primary grow" id="cont">Lanjut</button></div>` : ''}</div></div>`;
        $$('#stage .opt').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.k))));
        $('#cont')?.addEventListener('click', () => { i++; ask1(); });
        if (picked !== null) $('#cont').focus();
      };
      const choose = (k) => {
        if (picked !== null || !q.opts[k]) return;
        picked = k;
        const ok = k === q.a;
        results.push({ s, ok });
        studied(ok ? 1 : 0, 1); save();
        draw();
        if (ok) saySentence(s.zh, s.words, 0, s);
      };
      const onKey = (e) => {
        if (!$('#stage') || e.target.closest('input, textarea')) return;
        if (picked === null && /^[1-4]$/.test(e.key)) choose(Number(e.key) - 1);
        else if (picked !== null && e.key === 'Enter' && document.activeElement?.id !== 'cont') { i++; ask1(); }
      };
      document.addEventListener('keydown', onKey);
      cleanup = () => document.removeEventListener('keydown', onKey);
      draw();
    };
    start();
  });
}

/* Words opened recently (word page), newest first. Kept on this device only and not synced:
   shown on Cari Kata while the search box is empty. */
const HIST_KEY = 'kartu-mandarin.riwayat';
const HIST_MAX = 30;
const histGet = () => { try { const l = JSON.parse(localStorage.getItem(HIST_KEY)); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
const histSet = (l) => { try { localStorage.setItem(HIST_KEY, JSON.stringify(l.slice(0, HIST_MAX))); } catch (e) { /* storage full: history is optional */ } };
const histAdd = (h) => { if (h) histSet([h, ...histGet().filter((x) => x !== h)]); };

function searchView() {
  // A fresh visit starts empty (with the words seen lately); coming back keeps the last query.
  const startQuery = pendingQuery ?? (searchKeep ? S.lastQuery || '' : '');
  pendingQuery = null;
  app.innerHTML = `${top('Cari Kata', { back: '#' })}<div class="page">
    <div class="field"><label for="q">Hanzi, pinyin, Indonesia, atau Inggris</label><div class="qrow"><input id="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="学习 · xuexi · belajar" value="${esc(startQuery)}"><button type="button" class="btn" id="hw-toggle" aria-expanded="${hwOpen}" aria-controls="hw">${icon('pen')}<span>Tulis</span></button></div></div>
    <div id="res"></div></div>
    <div id="hw" class="hw dock" hidden></div>`;
  const input = $('#q');
  const run = () => {
    if (!input.isConnected) return; // a late timer or load after leaving the page
    const q = input.value;
    S.lastQuery = q;
    if (!WORDS.length) { shown = null; $('#res').innerHTML = '<p class="muted">Kamus sedang dimuat…</p>'; return; }
    if (!q.trim()) { shown = null; showHist(); return; }
    const sq = simplified(q).trim();
    // The full dictionary joins in once it is ready to be searched; the words of the sets do not wait for it.
    const ced = CED && isPrepared(CED) ? CED : null;
    const hits = searchWords(WORDS, sq, 60, ced, LEAD);
    // A sentence (or any hanzi that is not one word) is split into words; a phrase of the dictionary (几点了) comes before its words.
    const han = [...sq].filter(isHan).length;
    const isWord = (w) => DICT?.has(w) || CEDIX?.get(w)?.some((e) => !e.phrase);
    const parts = han >= 2 && !isWord(sq) ? segment(sq, isWord, 8).filter((x) => x.word || [...x.text].some(isHan)) : [];
    const pieceRow = (x) => {
      const own = WORDS.find((w) => w.h === x.text);
      const e = own || CEDIX?.get(x.text)?.[0];
      return e ? wordRow(e) : `<li><a class="wrow" href="${wordHref(x.text)}"><span class="h">${esc(zh(x.text))}</span><div class="m muted">Tidak ada di kamus</div></a></li>`;
    };
    const note = ced ? '' : `<div class="row cednote"><p class="muted">${cedNote('Kamus lengkap sedang dimuat; hasil di luar HSK akan muncul sebentar lagi.')}</p>${cedFail ? '<button type="button" class="btn sm" id="ced-again">Coba lagi</button>' : ''}</div>`;
    const list = (title, rows) => `<h2 class="sub">${title}</h2><ul class="terms">${rows.join('')}</ul>`;
    const rows = (l, x) => { const find = finder(x, LEAD); const pin = plainPy(x); return l.map((w) => wordRow(w, plainPy(w.p).startsWith(pin) ? null : find)); }; // found by its pinyin: nothing to point at
    // Typed in English: its words on top, or, when it is an Indonesian word or pinyin as well (air, main, he), as a row of links.
    const own = (x, l) => LEAD?.main.has(x.toLowerCase()) || l.some((w) => isJust(w, x));
    const eng = (x, exact) => { const { word, ids, guess } = ced && ENG && !han ? english(ENG, x, { exact, rank: (id) => rarity(entryOf(id, WORDS, ced)) }) : { ids: [] }; return { word, guess, hits: ids.map((id) => entryOf(id, WORDS, ced)).filter(Boolean) }; };
    const mine = own(sq, hits.slice(0, 5));
    const { word: enWord, hits: en, guess } = sq.length > 1 ? eng(sq, mine || hits.length > 20) : { hits: [] };
    const both = en.length > 0 && mine;
    const seen = (w) => hits.slice(0, 5).some((x) => x.h === w.h);
    const enNew = both && !seen(en[0]) ? en.filter((w) => !seen(w)).slice(0, 3) : [];
    const enRow = enNew.length ? `<div class="row near en"><span class="muted">Inggris</span>${enNew.map((w) => `<a class="btn sm hz" href="${wordHref(w.h)}">${esc(zh(w.h))}</a>`).join('')}</div>` : '';
    const enAll = en.length && !both ? list(`Bahasa Inggris “${esc(enWord)}”`, en.map((w) => wordRow(w))) : '';
    const enList = guess ? '' : enAll; // "librar", "libary": what it may be stands below what was found
    const rest = enList ? hits.filter((w) => !en.some((x) => x.h === w.h && x.p === w.p)) : hits;
    const found = rest.length ? list(rest.length >= 60 ? '60 hasil teratas' : `${rest.length} hasil${enList ? ' lain' : ''}`, rows(rest, sq)) : '';
    const base = ced && !han && !enList && hits.length < 60 ? searchBase(WORDS, sq, hits, 60 - hits.length, ced, LEAD) : null; // bantuanmu: the sentence with it, then "bantuan"
    const more = base ? list(`Hasil untuk “${esc(base.query)}”`, rows(base.hits, base.query)) : '';
    const split = parts.length > 1 ? list('Kata dalam teks ini', parts.map(pieceRow)) : '';
    // Nothing found: a slip of typing put right, or the words one by one.
    const near = () => {
      const n = ced && !han ? searchNear(WORDS, sq, 60, ced, LEAD) : {};
      if (n.hits?.length) return `${n.others.length ? `<div class="row near"><span class="muted">Atau</span>${n.others.map((x) => `<button type="button" class="btn sm" data-near="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}${list(`Hasil untuk “${esc(n.query)}”`, rows(n.hits, n.query))}`;
      if (enAll) return enAll;
      // Several English words that are no entry together: one by one.
      const parts1 = sq.split(/[\s,.!?]+/).filter((x) => x && !/^(a|an|the|to|of|is|are|am)$/i.test(x));
      const each = parts1.length > 1 && parts1.length < 9 ? parts1.map((x) => eng(x, true).hits[0]) : [];
      if (each.length && each.every(Boolean) && !parts1.every((x) => own(x, searchWords(WORDS, x, 3, ced, LEAD)))) return list('Kata per kata', each.filter((w, k) => each.indexOf(w) === k).map((w) => wordRow(w)));
      if (n.each) return list('Kata per kata', n.each.map((w) => wordRow(w)));
      return sq.length < 2 && !han ? '' : `<div class="empty"><p>Tidak ada kata yang cocok dengan “${esc(q)}”.</p></div>`; // the "u" of "uang"
    };
    const html = (CEDIX?.get(sq)?.some((e) => e.phrase) ? found + split : split + enRow + enList + found) + more + (found || split || enList ? (guess ? enAll : '') : near()) + note;
    // The same list again (a dictionary that finished loading added nothing) is left as it is, so
    // the page does not jump while it is scrolled.
    if (html === shown) return;
    $('#res').innerHTML = html; shown = html;
    $$('#res [data-near]').forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.near; run(); }));
    $('#ced-again')?.addEventListener('click', () => { cedFail = false; run(); warmSearch().then(run); });
  };
  let shown = null;
  // The empty box lists the words opened recently, with a way to clear them (and take that back).
  let cleared = null;
  function showHist() {
    const hist = histGet();
    if (cleared && !hist.length) {
      $('#res').innerHTML = '<div class="row hist-head"><p class="muted">Riwayat dihapus.</p><button type="button" class="btn ghost sm" id="hist-undo">Batalkan</button></div>';
      $('#hist-undo').addEventListener('click', () => { histSet(cleared); cleared = null; showHist(); });
      return;
    }
    if (!hist.length) { $('#res').innerHTML = ''; return; }
    const row = (h) => {
      const e = WORDS.find((w) => w.h === h) || CEDIX?.get(h)?.find((x) => x.h === h) || (DICT?.has(h) ? { h, p: DICT.get(h)[0][0], m: DICT.get(h)[0][1] } : null);
      return e ? wordRow(e) : `<li><a class="wrow" href="${wordHref(h)}"><span class="h">${esc(zh(h))}</span></a></li>`;
    };
    $('#res').innerHTML = `<div class="row hist-head"><h2 class="sub">Terakhir dilihat</h2><button type="button" class="btn ghost sm" id="hist-clear">Hapus riwayat</button></div><ul class="terms">${hist.map(row).join('')}</ul>`;
    $('#hist-clear').addEventListener('click', () => { cleared = hist; histSet([]); showHist(); });
  }
  let t = 0; let runMs = 60;
  const timed = () => { const a = performance.now(); run(); runMs = runMs * 0.5 + (performance.now() - a) * 0.5; };
  // The pause after a keystroke follows how long a search takes here: short on a fast phone (results
  // as you type), longer on a slow one (no search for every letter while typing).
  input.addEventListener('input', () => { S.lastQuery = input.value; clearTimeout(t); t = setTimeout(timed, Math.min(150, Math.max(40, runMs * 2))); });
  dictReady.then(run);
  loadLead().then(run);
  loadCedict().then(run);
  loadTrad().then(() => { if ((tradOn() || /\p{Script=Han}/u.test(input.value))) run(); });
  run();
  warmSearch().then(run).then(loadEnglish).then(run);
  // Each guess from the pad shows its results at once (after the pad has painted), not after the typing pause.
  const pad = hwField(input, { change: () => { clearTimeout(t); t = setTimeout(run, 0); }, backLabel: 'Hapus huruf terakhir di kotak cari' });
  if (!pad.open() && (!NATIVE || !input.value)) input.focus();
}

/** No docked pad on the page (before a page part that had one is drawn again). */
function hwOff() {
  document.body.classList.remove('hwdock');
  const pg = app.querySelector('.page');
  if (pg) pg.style.paddingBottom = '';
}
/**
 * A box for hanzi that can also be written in by hand, as in Cari Kata: the pen button (#hw-toggle)
 * docks the pad (#hw) at the bottom like a keyboard, and tapping the box brings the keyboard back.
 * As on a phone keyboard for hanzi, the best guess for the hanzi being drawn stands in the box after
 * every stroke; tapping a hanzi in the row keeps it (or swaps it) and clears the pad for the next.
 * Whether the pad or the keyboard is used is kept for the session (hwOpen), across these boxes.
 */
function hwField(input, { change = () => input.dispatchEvent(new Event('input', { bubbles: true })), backLabel = 'Hapus hanzi terakhir', keep = null } = {}) {
  const hw = $('#hw');
  const toggle = $('#hw-toggle');
  let base = ''; let guess = null; let shown = false;
  // Leave room under the page for the docked pad.
  const padRoom = () => { const pg = app.querySelector('.page'); if (pg) pg.style.paddingBottom = shown && hw.isConnected ? `${hw.offsetHeight + 24}px` : ''; };
  // `keep` (the row with the answer's buttons) is scrolled up above the pad when it opens.
  const reveal = () => {
    if (!keep?.isConnected || !shown) return;
    const below = keep.getBoundingClientRect().bottom - (hw.getBoundingClientRect().top - 12);
    if (below > 0) window.scrollBy(0, below);
  };
  const show = (on) => {
    shown = on; guess = null;
    hw.hidden = !on;
    document.body.classList.toggle('hwdock', on);
    toggle.setAttribute('aria-expanded', String(on));
    if (on) {
      input.blur();
      handwriting(hw, {
        backLabel,
        preview: (ch) => {
          // The box was changed some other way since the last guess: guess after what it holds now.
          if (guess === null || input.value !== base + guess) { guess = null; if (!ch) return; base = input.value; }
          guess = ch || null;
          input.value = base + ch;
          change();
        },
        pick: (ch) => { input.value = (guess !== null && input.value === base + guess ? base : input.value) + ch; guess = null; change(); },
        back: () => { input.value = [...input.value].slice(0, -1).join(''); guess = null; change(); },
        keyboard: () => { hwOpen = false; show(false); input.focus(); },
      });
    } else hw.innerHTML = '';
    padRoom();
    reveal();
  };
  // Stops once this pad has left the page: the next question's pad sets the room from then on.
  const ro = new ResizeObserver(() => { if (hw.isConnected) padRoom(); else ro.disconnect(); });
  ro.observe(hw);
  toggle.addEventListener('click', () => { hwOpen = !shown; show(hwOpen); });
  input.addEventListener('focus', () => { if (shown) { hwOpen = false; show(false); } });
  if (hwOpen === null) hwOpen = matchMedia('(pointer: coarse)').matches;
  if (hwOpen) show(true);
  // hide(): the box is done with (an answer was checked); the choice of pad or keyboard stays.
  return { open: () => shown, hide: () => { if (shown) show(false); } };
}

/**
 * Runs a generator a step at a time while the page is idle, so long set-up work never delays a tap or a slide; resolves
 * to what it returns. `wait`: how long a step may wait for an idle moment, short for work that someone is waiting for.
 */
function idleRun(gen, wait = 3000) {
  const later = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: wait }) : setTimeout(f, Math.min(30, wait / 10)));
  return new Promise((ok, fail) => {
    const step = (dl) => {
      if (document.documentElement.dataset.way) { setTimeout(later, 60, step); return; } // a screen is sliding in (turnTo)
      const until = performance.now() + 8;
      try {
        let r;
        do r = gen.next(); while (!r.done && (dl && !dl.didTimeout ? dl.timeRemaining() > 2 : performance.now() < until));
        if (r.done) ok(r.value); else later(step);
      } catch (e) { fail(e); }
    };
    later(step);
  });
}
/** First-search work done ahead of time: the dictionary with its indexes, and the traditional-hanzi table. */
let warming = null;
function warmSearch() {
  warming ||= Promise.all([dictReady, loadCedict(), loadTrad()])
    .then(() => idleRun(prepareSearch(WORDS, CED), 60))
    .then(() => { if (TRAD) simplified('學'); })
    .finally(() => { warming = null; });
  return warming;
}

/* ---------- search by drawing a hanzi ---------- */

let hwOpen = null; // null: open on touch screens, closed with a mouse
/* Lookup runs in a worker (web/lib/hwr-worker.js); if workers are unavailable it runs here.
   The stroke templates (web/hwr.txt, about 1.5 MB) are loaded the first time Tulis is opened. */
let hwrWorker = null; let hwrSeq = 0; const hwrWait = new Map();
let HWR = null; let hwrLocal = null;
function hwrLocalLoad() {
  hwrLocal ||= fetch('hwr.txt').then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status))))
    .then((t) => { HWR = parseTemplates(t); return true; })
    .catch(() => { hwrLocal = null; return false; });
  return hwrLocal;
}
function hwrAsk(msg) {
  if (hwrWorker === null) {
    try {
      hwrWorker = new Worker('lib/hwr-worker.js', { type: 'module' });
      hwrWorker.onmessage = (e) => { const done = hwrWait.get(e.data.id); hwrWait.delete(e.data.id); done?.(e.data); };
      hwrWorker.onerror = () => { hwrWorker.terminate(); hwrWorker = false; for (const [id, done] of hwrWait) { hwrWait.delete(id); done(null); } };
    } catch (e) { hwrWorker = false; }
  }
  if (!hwrWorker) return Promise.resolve(null);
  return new Promise((resolve) => { const id = ++hwrSeq; hwrWait.set(id, resolve); hwrWorker.postMessage({ ...msg, id }); });
}
/** Resolves true once handwriting lookup can run. */
async function hwrLoad() {
  const r = await hwrAsk({ load: true });
  if (r) { if (r.ok) return true; hwrWorker?.terminate?.(); hwrWorker = false; }
  return hwrLocalLoad();
}
/** The best matches for a drawing of `ch`, and how it was written: { chars, check: { order, reversed } }. */
async function hwrCheck(strokes, ch) {
  const r = hwrWorker ? await hwrAsk({ strokes, check: ch }) : null;
  if (r?.chars) return { chars: r.chars, check: r.check || null };
  if (await hwrLocalLoad()) return { chars: recognize(HWR, strokes, 12), check: strokeCheck(HWR, strokes, ch) };
  return { chars: [], check: null };
}
/** Whether a character can be recognised (has a stroke template). */
async function hwrHas(ch) {
  const r = hwrWorker ? await hwrAsk({ has: ch }) : null;
  if (r) return Boolean(r.ok);
  return (await hwrLocalLoad()) && HWR.some((t) => t.ch === ch);
}
/** The best-matching characters for a drawing, best first. */
async function hwrLookup(strokes) {
  const r = hwrWorker ? await hwrAsk({ strokes }) : null;
  if (r?.chars) return r.chars;
  if (await hwrLocalLoad()) return recognize(HWR, strokes, 12);
  return [];
}

/**
 * A square pad for writing one hanzi freely (Tulis, mode Bebas), on top of the practice-square
 * grid of `box`. `onChange(n)` gets the number of strokes after each change. Returns the strokes
 * (points in units of the pad's side) and undo / clear / ghost(ch): ghost draws the answer faintly
 * under the ink, '' hides it.
 */
function freePad(box, color, onChange) {
  box.innerHTML = '<canvas class="fpad" aria-label="Papan untuk menulis hanzi dengan jari atau mouse"></canvas>';
  const cv = box.firstElementChild;
  const strokes = [];
  let cur = null; let finger = null; let shade = ''; let painted = 0; let frame = 0;
  const css = getComputedStyle(document.documentElement);
  const font = css.getPropertyValue('--hz').trim() || 'serif';
  const line = (g, st, from) => {
    const W = cv.width;
    g.strokeStyle = color || css.getPropertyValue('--ink').trim() || '#1d1715';
    g.lineWidth = W / 22; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(st[from][0] * W, st[from][1] * W);
    for (let j = from + 1; j < st.length; j++) g.lineTo(st[j][0] * W, st[j][1] * W);
    if (st.length === 1) g.lineTo(st[0][0] * W + 0.1, st[0][1] * W);
    g.stroke();
  };
  const draw = () => {
    const g = cv.getContext('2d'); const W = cv.width;
    g.clearRect(0, 0, W, W);
    if (shade) {
      g.fillStyle = 'rgba(120,112,106,.28)';
      g.font = `${Math.round(W * 0.8)}px ${font}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(shade, W / 2, W * 0.53);
    }
    for (const st of cur ? [...strokes, cur] : strokes) line(g, st, 0);
    painted = cur ? cur.length : 0;
  };
  const size = () => {
    const w = Math.round(cv.clientWidth * (window.devicePixelRatio || 1));
    if (w && w !== cv.width) { cv.width = cv.height = w; draw(); }
  };
  const changed = () => { draw(); onChange?.(strokes.length); };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width]; };
  cv.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    finger = e.pointerId; // the newest one writes; a thumb that rests on the pad does not
    cur = [at(e)];
    draw();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== finger) return;
    for (const ev of e.getCoalescedEvents?.() || [e]) cur.push(at(ev));
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      if (!cur || cur.length <= painted) return;
      line(cv.getContext('2d'), cur, Math.max(0, painted - 1));
      painted = cur.length;
    });
  });
  cv.addEventListener('pointerup', (e) => { if (!cur || e.pointerId !== finger) return; strokes.push(cur); cur = null; changed(); });
  cv.addEventListener('pointercancel', (e) => { if (e.pointerId === finger) { cur = null; draw(); } }); // see strokeCut
  new ResizeObserver(() => { if (cv.isConnected) size(); }).observe(cv);
  size();
  return {
    strokes,
    undo: () => { strokes.pop(); changed(); },
    clear: () => { strokes.length = 0; changed(); },
    ghost: (ch) => { shade = ch || ''; draw(); },
  };
}

/**
 * A drawing pad in `box`: a row of matching hanzi, the drawing area, and a column of keys.
 * Candidates update after every stroke; tapping one calls `on.pick(ch)` and clears the pad.
 * `on.back()` deletes the last character of the query, `on.keyboard()` switches to typing.
 */
// One colour-scheme listener for every pad, pointing at the newest: a listener per pad would keep
// each old pad, its canvas (several MB on a sharp phone screen) and its page alive, as measured:
// Dikte makes a pad for every question.
let hwRepaint = null;
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => hwRepaint?.());
function handwriting(box, on) {
  box.innerHTML = `<div class="hw-cands" id="hw-cands" role="group" aria-label="Hanzi yang cocok" aria-live="polite"><p class="muted">Memuat data tulisan tangan…</p></div>
    <div class="hw-body"><div class="hw-pad"><canvas id="hw-canvas" aria-label="Papan untuk menggambar satu hanzi dengan jari atau mouse"></canvas></div>
    <div class="hw-keys">
      <button type="button" class="hw-k" id="hw-undo" aria-label="Batalkan goresan terakhir" disabled>${icon('undo')}<span>Goresan</span></button>
      <button type="button" class="hw-k" id="hw-clear" aria-label="Bersihkan papan" disabled>${icon('x')}<span>Bersihkan</span></button>
      <button type="button" class="hw-k" id="hw-back" aria-label="${esc(on.backLabel || 'Hapus huruf terakhir')}">${icon('erase')}<span>Hapus</span></button>
      <button type="button" class="hw-k" id="hw-kbd" aria-label="Ketik dengan keyboard">${icon('keyboard')}<span>Ketik</span></button>
    </div></div>`;
  const cv = $('#hw-canvas');
  const cands = $('#hw-cands');
  const strokes = [];
  let cur = null; let finger = null;
  // Colours are read once (reading CSS while results are drawn would hold up the page).
  let pal = null;
  const colors = () => {
    if (pal) return pal;
    const css = getComputedStyle(document.documentElement);
    return (pal = { grid: css.getPropertyValue('--grid').trim() || 'rgba(200,16,46,.28)', ink: css.getPropertyValue('--ink').trim() || '#1d1715' });
  };
  const size = () => {
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(cv.clientWidth * dpr); cv.height = Math.round(cv.clientHeight * dpr);
    draw();
  };
  // Points are kept in units of the pad's height, so a wide pad does not stretch the drawing.
  const draw = () => {
    const g = cv.getContext('2d');
    const W = cv.width, H = cv.height, ox = (W - H) / 2;
    g.clearRect(0, 0, W, H);
    // guide: a square in the middle with its cross and diagonals, as on practice paper
    g.strokeStyle = colors().grid;
    g.lineWidth = Math.max(1, H / 300);
    g.setLineDash([H / 60, H / 60]);
    g.beginPath();
    g.moveTo(ox + H / 2, 0); g.lineTo(ox + H / 2, H); g.moveTo(ox, H / 2); g.lineTo(ox + H, H / 2);
    g.moveTo(ox, 0); g.lineTo(ox + H, H); g.moveTo(ox + H, 0); g.lineTo(ox, H);
    g.rect(ox, 0, H, H);
    g.stroke();
    g.setLineDash([]);
    for (const st of strokes.concat(cur ? [cur] : [])) line(g, st, 0);
    painted = cur ? cur.length : 0;
  };
  const line = (g, st, from) => {
    const H = cv.height;
    g.strokeStyle = colors().ink;
    g.lineWidth = H / 30; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(st[from][0] * H, st[from][1] * H);
    for (let i = from + 1; i < st.length; i++) g.lineTo(st[i][0] * H, st[i][1] * H);
    if (st.length === 1) g.lineTo(st[0][0] * H + 0.1, st[0][1] * H);
    g.stroke();
  };
  // While a stroke is drawn, only its new part is painted, once per frame.
  let painted = 0; let frame = 0;
  const paintTail = () => {
    frame = 0;
    if (!cur || cur.length <= painted) return;
    line(cv.getContext('2d'), cur, Math.max(0, painted - 1));
    painted = cur.length;
  };
  let loaded = false; let asked = 0;
  const update = async () => {
    $('#hw-undo').disabled = $('#hw-clear').disabled = !strokes.length;
    if (!loaded) return;
    const ask = ++asked;
    if (!strokes.length) { cands.setAttribute('aria-busy', 'false'); cands.innerHTML = '<p class="muted">Gambar satu hanzi di papan.</p>'; on.preview?.(''); return; }
    cands.setAttribute('aria-busy', 'true');
    const got = await hwrLookup(strokes.map((s) => s.slice()));
    if (ask !== asked || !cv.isConnected) return; // a newer stroke is already being looked up
    cands.setAttribute('aria-busy', 'false');
    // With on.preview the best guess already stands in the search box (marked here); tapping a
    // hanzi keeps it there and clears the pad for the next one.
    const mark = on.preview ? 0 : -1;
    cands.innerHTML = got.map((ch, i) => `<button type="button" class="hw-c hz${i === mark ? ' cur' : ''}" lang="zh-CN" data-ch="${esc(ch)}"${i === mark ? ' aria-current="true"' : ''}>${esc(ch)}</button>`).join('');
    on.preview?.(got[0] || '');
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.height, (e.clientY - r.top) / r.height]; };
  cv.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    finger = e.pointerId; // the newest one writes; a thumb that rests on the pad does not
    cur = [at(e)];
    draw();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== finger) return;
    for (const ev of e.getCoalescedEvents?.() || [e]) cur.push(at(ev));
    frame ||= requestAnimationFrame(paintTail);
  });
  cv.addEventListener('pointerup', (e) => {
    if (!cur || e.pointerId !== finger) return;
    strokes.push(cur); cur = null;
    draw(); update();
  });
  cv.addEventListener('pointercancel', (e) => { if (e.pointerId === finger) { cur = null; draw(); } }); // see strokeCut
  $('#hw-undo').addEventListener('click', () => { strokes.pop(); draw(); update(); });
  const clear = () => { strokes.length = 0; draw(); update(); };
  $('#hw-clear').addEventListener('click', clear);
  // Hapus takes away the hanzi being drawn, or else the last one in the box.
  $('#hw-back').addEventListener('click', () => (strokes.length && on.preview ? clear() : on.back()));
  $('#hw-kbd').addEventListener('click', () => on.keyboard());
  cands.addEventListener('click', (e) => {
    const b = e.target.closest('.hw-c');
    if (!b) return;
    on.pick(b.dataset.ch);
    clear();
  });
  hwRepaint = () => { pal = null; if (cv.isConnected) draw(); };
  new ResizeObserver(() => { const dpr = window.devicePixelRatio || 1; if (cv.isConnected && (cv.width !== Math.round(cv.clientWidth * dpr) || cv.height !== Math.round(cv.clientHeight * dpr))) size(); }).observe(cv);
  size();
  hwrLoad().then((ok) => {
    if (!cv.isConnected) return;
    loaded = ok;
    if (!ok) { cands.innerHTML = '<p class="muted">Data tulisan tangan belum dapat dimuat. Periksa koneksi internet, lalu tutup dan buka lagi Tulis.</p>'; return; }
    update();
  });
}

/* ---------- latihan: susun kalimat, dikte, ujian HSK ---------- */

const PRACT_ROUND = 8;
const practLv = (raw) => Math.min(6, Math.max(1, Number(raw) || S.set.practLv || 1));
const levelChips = (lv, base, last = 6) => [1, 2, 3, 4, 5, 6].slice(0, last).map((l) => `<a class="chip" href="#${base}/${l}" ${(lv === l) ? 'aria-current="page"' : ''}>HSK ${l}</a>`).join('');
/** A sentence with pinyin over each word (no tap-to-look-up: it is the answer). */
const sentHtml = (words) => `<span class="sent hz" lang="zh-CN">${rubyOf(words)}</span>`;
/** The right answer under a drill question: sentence, translation, listen and record. */
const sentAnswer = (s) => `<div class="sentans">${sentHtml(s.words)}<div class="m">${esc(s.tr)}</div><div class="row">${sayBtn(s.zh, 'btn', '', s)}${recBtns(s.zh)}</div></div>`;

function practiceView(_, raw) {
  const lv = practLv(raw);
  if (S.set.practLv !== lv) { S.set.practLv = lv; saveQuiet(); }
  const ex = (S.exams || {})[lv];
  const mode = (href, ic, title, sub) => `<a class="mode" href="${href}">${icon(ic)}<span>${title}</span><small>${sub}</small></a>`;
  app.innerHTML = `${top('Latihan', { back: '', kicker: 'Kalimat dan ujian per tingkat HSK', act: 'angkat' })}
  <div class="page"><div class="tools levels six">${levelChips(lv, 'latihan')}</div>
    <a class="mockcta" href="#simulasi/${lv}">${icon('test')}<span><b>Simulasi ujian HSK ${lv} (HSK 3.0)</b><small>${MOCK_FORMAT[lv].L + MOCK_FORMAT[lv].R + MOCK_FORMAT[lv].W} soal: ${MOCK_FORMAT[lv].W ? 'mendengar, membaca, dan menulis' : 'mendengar dan membaca'} · ${MOCK_FORMAT[lv].min} menit · dinilai setelah dikumpulkan${S.mockRun?.mock.lv === lv ? ' · <b>sedang berlangsung</b>' : ''}</small></span>${icon('right')}</a>
    <div class="modes">
      ${mode(`#susun/${lv}`, 'swap', 'Susun kalimat', `Mengurutkan kata menjadi kalimat HSK ${lv}`)}
      ${mode(`#simak/${lv}`, 'ear', 'Simak cerita', 'Mendengarkan cerita per kalimat, lalu menjawab soal')}
      ${mode(`#artik/${lv}`, 'bubble', 'Arti kalimat', 'Mendengarkan kalimat, lalu memilih artinya')}
      ${mode(`#dikte/${lv}`, 'keyboard', 'Dikte', 'Mendengarkan kalimat, lalu menulisnya')}
      ${mode(`#pasnada/${lv}`, 'tone', 'Pasangan nada', 'Mendengarkan kata dua suku, lalu memilih nadanya')}
      ${mode(`#sandhi/${lv}`, 'tone', 'Perubahan nada', 'Nada 3 + 3, serta bù dan yī yang berubah nada')}
      ${mode(`#liang/${lv}`, 'cards', 'Kata penggolong', 'Memilih kata penggolong yang tepat untuk kata benda')}
      ${mode(`#tbq/${lv}`, 'pen', 'Tata bahasa', `Mengisi bagian kalimat yang kosong (HSK ${lv})`)}
      ${mode(`#ujian/${lv}`, 'learn', `Kuis kosakata HSK ${lv}`, ex ? `Nilai terbaik ${esc(ex.best)}` : '20 soal dalam 10 menit')}
    </div>
    <p class="muted intro" style="margin-top:14px">Kalimat diambil dari bacaan HSK ${lv}.</p>
  </div>`;
}

/** Results of a sentence round: score, the sentences to repeat, and what to do next. */
function sentDone(results, again, back) {
  const right = results.filter((r) => r.ok).length;
  const pct = Math.round((right / results.length) * 100);
  const wrong = results.filter((r) => !r.ok);
  $('#stage').innerHTML = `${scoreHtml(`${pct}%`, `${right} dari ${results.length} benar`, pct === 100 ? 'Sempurna.' : pct >= 75 ? 'Bagus, sedikit lagi sempurna.' : 'Ulangi kalimat yang salah, atau baca dulu bacaannya.', pct)}
    ${wrong.length ? `<div class="sec"><h2>Perlu diulang (${wrong.length})</h2><ul class="slist">${wrong.map((r) => `<li>${sentHtml(r.s.words)}<div class="m">${esc(r.s.tr)}</div>${sentBtn(r.s)}</li>`).join('')}</ul></div>` : ''}
    <div class="row"><button type="button" class="btn primary" id="again">Ronde baru</button>${wrong.length ? '<button type="button" class="btn" id="redo">Ulangi yang salah</button>' : ''}<a class="btn ghost" href="${back}">Selesai</a></div>`;
  $('#again').addEventListener('click', () => again());
  $('#redo')?.addEventListener('click', () => again(wrong.map((r) => r.s)));
  fromTop();
}

/** Loads the sentences of a level, then runs `run(list)` if the page is still open. */
function withSentences(lv, raw, name, run, chapter = '') {
  return loadReadings().then((all) => {
    const [now, nowRaw] = location.hash.replace(/^#\/?/, '').split('/');
    if (now !== name || nowRaw !== raw) return;
    const list = sentencesOf(all, lv, chapter);
    if (!list.length && all.length && chapter) { location.replace(`#latihan/${lv}`); return; } // a story of an earlier version
    if (!list.length) { $('#stage').innerHTML = '<p class="muted">Kalimat belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.</p>'; return; }
    run(list);
  });
}

/* ---------- answering aloud: speech to text ---------- */

/** A speech recognizer: the Android plugin in the app, the Web Speech API in a browser that has one. */
const webSR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const canHear = () => (NATIVE ? !!Plugins.SpeechRecognition : !!webSR());
let hearStop = null;
/** Listens for one Mandarin utterance; resolves with the recognizer's guesses, best first. */
async function hearZh() {
  if (NATIVE) {
    const P = Plugins.SpeechRecognition;
    const { available } = await P.available();
    if (!available) throw new Error('unavailable');
    let perm = await P.checkPermissions();
    if (perm.speechRecognition !== 'granted') perm = await P.requestPermissions();
    if (perm.speechRecognition !== 'granted') throw new Error('denied');
    hearStop = () => P.stop().catch(() => {});
    const r = await P.start({ language: 'zh-CN', maxResults: 5, partialResults: false, popup: false });
    return r.matches || [];
  }
  return new Promise((resolve, reject) => {
    const rec = new (webSR())();
    rec.lang = 'zh-CN'; rec.maxAlternatives = 5; rec.interimResults = false; rec.continuous = false;
    let got = [];
    rec.onresult = (e) => { got = [...e.results[0]].map((a) => a.transcript); };
    rec.onerror = (e) => reject(new Error(e.error === 'not-allowed' ? 'denied' : e.error || 'error'));
    rec.onend = () => resolve(got);
    hearStop = () => rec.stop();
    rec.start();
  });
}
let CHAR_PY = null;
/** The readings of one character, from the dictionary's words (知 → zhi1), for homophones. */
function charReadings(ch) {
  if (!DICT) return [];
  if (!CHAR_PY) {
    CHAR_PY = new Map();
    for (const [h, rows] of DICT) {
      const cs = [...h];
      for (const r of rows) if (r[2]?.length === cs.length) cs.forEach((c, i) => { const l = CHAR_PY.get(c) || new Set(); l.add(r[2][i]); CHAR_PY.set(c, l); });
    }
  }
  return [...(CHAR_PY.get(ch) || [])];
}
/** What went wrong while listening; `other` is what the learner can do instead on this screen. */
const hearErr = (e, other = 'susun dengan ubin') => (e?.message === 'denied' ? 'Izin mikrofon ditolak. Izinkan di pengaturan perangkat.'
  : e?.message === 'unavailable' ? `Pengenal suara tidak tersedia di perangkat ini. Silakan ${other}.`
    : e?.message === 'no-speech' ? 'Tidak ada suara yang terdengar. Coba lagi.'
      : e?.message === 'network' ? 'Pengenal suara butuh koneksi internet.' : `Suara belum bisa dikenali. Coba lagi, atau ${other}.`);

/** Tiles fly between the bank and the sentence: call this before they are drawn again, and what it returns afterwards. */
function tileFlight() {
  const from = new Map();
  const free = () => $$('.bank .wtile:not([disabled])');
  free().forEach((b) => from.set(b.dataset.k, b.getBoundingClientRect()));
  $$('.build .wtile').forEach((b) => from.set(b.dataset.t, b.getBoundingClientRect()));
  return () => {
    $$('.build .wtile').forEach((b) => glide(b, from.get(b.dataset.t)));
    free().forEach((b) => glide(b, from.get(b.dataset.k)));
  };
}
/** A drill tile in the chosen script: each joined word converted on its own pinyin. */
const tileHz = (t) => t.parts.map(([w, p]) => zh(w, p)).join('');

/** A built reading chapter by id (b3-31, h1-02), if `raw` names one. */
const chapterOf = (raw) => (/^[a-z]\d-\d+$/.test(raw || '') ? (READINGS || []).find((p) => p.id === raw) || { id: raw, lv: Number(raw[1]) } : null);

/**
 * One sentence to put in order, with tiles or aloud, drawn in #stage. `head()` is the progress above it;
 * `mark(ok)` is called once it is answered (and again with true when the learner counts an order of their
 * own as right), `next()` after Lanjut.
 */
function askOrder(s, { head, mark, next }) {
  const stage = $('#stage');
  const tiles = tilesFor(s.words);
  const answers = answersOf(s.words);
  const others = answers.slice(1);
  const picked = [];
  let verdict = null; // null while answering, then { ok }
  let listening = false; let heard = ''; // answering aloud: listening now, and the last miss
  let over = false; // Lanjut was pressed
  const draw = () => {
    const full = picked.length === tiles.length;
    const fly = tileFlight();
    stage.innerHTML = `${head()}<div class="q">
      <div class="prompt"><span class="label">Susun kata-kata ini menjadi kalimat yang berarti:</span><p class="trq">${esc(s.tr)}</p></div>
      <div class="build${verdict ? (verdict.ok ? ' ok' : ' bad') : ''}" id="build" aria-label="Kalimat Anda">${verdict?.said ? `<span class="hz" lang="zh-CN" style="font-size:22px">${esc(zh(verdict.said))}</span>` : picked.length ? picked.map((k, j) => `<button type="button" class="wtile hz" data-j="${j}" data-t="${k}" ${verdict ? 'disabled' : ''}>${esc(tileHz(tiles[k]))}</button>`).join('') : '<span class="muted">Ketuk kata di bawah sesuai urutan.</span>'}</div>
      ${verdict ? '' : `<div class="bank">${tiles.map((t, k) => `<button type="button" class="wtile hz" data-k="${k}" ${picked.includes(k) ? 'disabled' : ''}>${esc(tileHz(t))}</button>`).join('')}</div>
      <div class="row"><button type="button" class="btn primary grow" id="check" ${full ? '' : 'disabled'}>Periksa</button>${canHear() ? `<button type="button" class="btn${listening ? ' recording' : ''}" id="speak" aria-pressed="${listening}" aria-label="${listening ? 'Berhenti mendengarkan' : 'Jawab dengan suara'}">${icon('mic')}</button>` : ''}<button type="button" class="btn ghost" id="idk">Tidak tahu</button></div>
      ${listening ? '<p class="muted" style="margin:8px 0 0">Mendengarkan… ucapkan kalimatnya dalam bahasa Mandarin.</p>' : heard ? `<p class="muted" style="margin:8px 0 0">Terdengar: <span class="hz" lang="zh-CN">${esc(heard)}</span>. Belum cocok. Coba ucapkan lagi, atau susun dengan ubin.</p>` : ''}`}
      <div id="fb">${verdict ? `<div class="feedback ${verdict.ok ? 'ok' : 'bad'}">${verdict.own ? 'Dihitung benar atas penilaian Anda. Urutan aslinya:' : verdict.ok ? (verdict.alt ? 'Benar! Urutan Anda juga tepat. Urutan aslinya:' : 'Benar!') : 'Belum tepat. Urutan yang benar:'}</div>${sentAnswer(s)}
        ${!verdict.ok && others.length ? `<p class="muted" style="margin:8px 0 0">Juga benar: <span class="hz" lang="zh-CN">${others.map((o) => esc(zh(o))).join(' · ')}</span></p>` : ''}
        <div class="row" style="margin-top:10px"><button type="button" class="btn primary grow" id="cont">Lanjut</button>${!verdict.ok && verdict.tried ? '<button type="button" class="btn ghost" id="mine">Jawaban saya juga benar</button>' : ''}</div>` : ''}</div></div>`;
    fly();
    $$('#stage .bank .wtile').forEach((b) => b.addEventListener('click', () => { picked.push(Number(b.dataset.k)); draw(); }));
    $$('#build .wtile').forEach((b) => b.addEventListener('click', () => { picked.splice(Number(b.dataset.j), 1); draw(); }));
    const finish = (ok, said) => {
      verdict = { ok, tried: !!said, alt: ok && said !== answers[0] };
      mark(ok);
      studied(ok ? 1 : 0, 1); save();
      draw();
    };
    $('#check')?.addEventListener('click', () => { const said = picked.map((k) => tiles[k].w); finish(orderOk(said, s.words), said.join('')); });
    $('#idk')?.addEventListener('click', () => finish(false));
    $('#speak')?.addEventListener('click', async () => {
      if (listening) { hearStop?.(); return; }
      listening = true; heard = ''; draw();
      const waits = () => !verdict && !over && stage.isConnected; // still this question, on this screen
      try {
        const guesses = await hearZh();
        await dictReady; // homophones are checked against the dictionary
        listening = false;
        if (!waits()) return;
        const said = guesses.map((g) => spokenMatch(g, s.words, charReadings)).find(Boolean);
        if (said) { finish(true, said); verdict.said = said; draw(); return; }
        heard = heardHan(guesses[0] || '');
        if (!heard) toast(hearErr({ message: 'no-speech' }));
      } catch (e) { listening = false; if (waits()) toast(hearErr(e)); }
      if (waits()) draw();
    });
    // The app knows only the common other orders; a learner sure of another one can count it.
    $('#mine')?.addEventListener('click', () => {
      verdict = { ok: true, own: true };
      mark(true);
      const row = S.log?.[localDay()]; if (row) row[1]++;
      save(); draw();
    });
    $('#cont')?.addEventListener('click', () => { over = true; hearStop?.(); next(); });
    if (verdict) { $('#cont').focus(); if (verdict.ok) saySentence(s.zh, s.words, 0, s); }
  };
  draw();
}

function susunView(_, raw) {
  // #susun/3 drills HSK 3; #susun/b3-31 drills only the sentences of that reading chapter.
  const ch = chapterOf(raw);
  const lv = ch ? Math.min(6, Math.max(1, ch.lv || 1)) : practLv(raw);
  const back = ch ? `#readp/${raw}` : `#latihan/${lv}`;
  app.innerHTML = `${top('Susun kalimat', { kicker: ch?.t ? `HSK ${lv} · ${zh(ch.t)}` : `HSK ${lv}`, back })}<div class="page study"><div id="stage"><p class="muted wait">Memuat kalimat…</p></div></div>`;
  cleanup = () => hearStop?.();
  return withSentences(lv, raw, 'susun', (list) => {
    const t = ch && READINGS.find((p) => p.id === raw)?.t;
    if (t) $('header.top h1').innerHTML = headHtml('Susun kalimat', `HSK ${lv} · ${zh(t)}`);
    let qs = []; let i = 0; let results = [];
    const start = (only) => { qs = shuffle(only || list).slice(0, PRACT_ROUND); i = 0; results = []; ask1(); };
    const ask1 = () => {
      if (i >= qs.length) { sentDone(results, start, back); return; }
      const s = qs[i];
      askOrder(s, {
        head: () => drillHead(i, qs.length, results.filter((r) => r.ok).length),
        mark: (ok) => { results[i] = { s, ok }; },
        next: () => { i++; ask1(); },
      });
    };
    start();
  }, ch ? raw : '');
}

function dikteView(_, raw) {
  const lv = practLv(raw);
  const hzMode = S.set.dictMode === 'hz';
  app.innerHTML = `${top('Dikte', { kicker: `HSK ${lv}`, back: `#latihan/${lv}` })}<div class="page study">
    <div id="stage"><p class="muted wait">Memuat kalimat…</p></div></div>`;
  $('#stage').addEventListener('click', (e) => { if (e.target.closest('#dmode')) { S.set.dictMode = hzMode ? 'py' : 'hz'; save(); dikteView(_, raw); } });
  return withSentences(lv, raw, 'dikte', (list) => {
    let qs = []; let i = 0; let results = [];
    const start = (only) => { qs = shuffle(only || list).slice(0, PRACT_ROUND); i = 0; results = []; ask1(); };
    const ask1 = () => {
      if (i >= qs.length) { sentDone(results, start, `#latihan/${lv}`); return; }
      const s = qs[i];
      const right = results.filter((r) => r.ok).length;
      hwOff();
      $('#stage').innerHTML = `${drillHead(i, qs.length, right, wayBtn('dmode', hzMode ? 'tulis hanzi' : 'tulis pinyin'))}<div class="q">
        <div class="prompt"><span class="label">Dengarkan kalimat, lalu tulis ${hzMode ? 'hanzinya' : 'pinyinnya'}</span>
          <div class="row" style="justify-content:center"><button type="button" class="btn big-say" id="play">${icon('sound')} Putar</button><button type="button" class="btn" id="slow">Pelan</button><button type="button" class="btn ghost" id="hint">Petunjuk</button></div>
          <p class="trq" id="hinttext" hidden>${esc(s.tr)}</p></div>
        <form id="f" class="field" autocomplete="off"><label for="ans">${hzMode ? 'Hanzi (tanda baca boleh diabaikan)' : `Pinyin ${S.set.strict ? 'dengan nada (angka atau tanda)' : '(nada boleh diabaikan)'}`}</label>
          ${hzMode ? '<div class="qrow tall">' : ''}<textarea id="ans" rows="2" ${hzMode ? 'lang="zh-CN" class="hz-in"' : 'autocapitalize="off" spellcheck="false"'} placeholder="${hzMode ? 'mis. 我是学生' : S.set.strict ? 'mis. wo3 shi4 xue2sheng' : 'mis. wo shi xuesheng'}"></textarea>${hzMode ? `<button type="button" class="btn" id="hw-toggle" aria-expanded="false" aria-controls="hw">${icon('pen')}<span>Tulis</span></button></div>` : ''}
          <div class="row"><button class="btn primary grow">Periksa</button><button type="button" class="btn ghost" id="idk">Tidak tahu</button></div></form>
        <div id="fb"></div></div>${hzMode ? '<div id="hw" class="hw dock" hidden></div>' : ''}`;
      $('#play').addEventListener('click', () => saySentence(s.zh, s.words, 0, s));
      $('#slow').addEventListener('click', () => saySentence(s.zh, s.words, 0.5, s));
      $('#hint').addEventListener('click', () => { $('#hinttext').hidden = false; $('#hint').disabled = true; });
      saySentence(s.zh, s.words, 0, s);
      const input = $('#ans');
      const pad = hzMode ? hwField(input, { backLabel: 'Hapus hanzi terakhir di kotak jawaban', keep: $('#f .row') }) : null;
      if (!pad?.open()) input.focus();
      const finish = (ok, note) => {
        $('#f').hidden = true;
        pad?.hide();
        results.push({ s, ok });
        studied(ok ? 1 : 0, 1); save();
        $('#fb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">${ok ? 'Benar!' : 'Belum tepat.'}${note ? `<span class="ans">${esc(note)}</span>` : ''}</div>${sentAnswer(s)}
          <div class="row" style="margin-top:10px"><button type="button" class="btn primary grow" id="cont">Lanjut</button></div>`;
        $('#cont').addEventListener('click', () => { i++; ask1(); });
        $('#cont').focus();
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#f').requestSubmit(); } });
      $('#f').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (!v) return;
        if (hzMode) {
          const r = dictationScore(v, s.zh);
          finish(r.ok, r.ok ? '' : `${r.right} dari ${r.total} hanzi tepat. Jawaban Anda: ${v}`);
        } else {
          const ok = pinyinSentenceOk(v, s.words, S.set.strict);
          finish(ok, ok ? '' : `Jawaban Anda: ${v}`);
        }
      });
      $('#idk').addEventListener('click', () => finish(false, ''));
    };
    start();
  });
}

/* ---------- listening: a story sentence by sentence, and the meaning of a heard sentence ---------- */

const listenLog = () => S.listens || (S.listens = {});
function stopSpeech() {
  sounds++; silent();
  stopFiles();
  window.speechSynthesis?.cancel();
  if (NATIVE) Plugins.TextToSpeech?.stop().catch(() => {});
}

function simakView(_, raw) {
  const lv = practLv(raw);
  if (S.set.practLv !== lv) { S.set.practLv = lv; saveQuiet(); }
  app.innerHTML = `${top('Simak cerita', { kicker: `HSK ${lv}`, back: `#latihan/${lv}` })}
  <div class="page"><div class="tools levels tabs six" role="navigation" aria-label="Tingkat">${levelChips(lv, 'simak')}</div><div id="slist"><p class="muted wait">Memuat cerita…</p></div></div>`;
  return loadReadings().then((all) => {
    if (!$('#slist') || location.hash.replace(/^#\/?/, '').split('/')[0] !== 'simak') return;
    const babs = all.filter((p) => p.lv === lv && p.bab).sort((a, b) => a.id.localeCompare(b.id));
    const extra = all.filter((p) => p.lv === lv && !p.bab);
    const logs = listenLog();
    const item = (p, num) => {
      const log = logs[p.id];
      return `<a class="rcard${num ? ' num' : ''}${log ? ' done' : ''}" href="#dengarp/${esc(p.id)}">${num ? `<span class="rno" aria-hidden="true">${log ? icon('check') : num}</span>` : ''}<span class="rbody"><span class="rt hz">${esc(zh(p.t))}</span><span class="ri">${mixHz(p.ti)}</span>
        <span class="meta">${babTopic(p)}${storySentences(p).length} kalimat${p.q.length && !log ? ` · ${p.q.length} soal` : ''}${log ? ` <span class="tag ok">${log.n ? `${esc(log.score)}/${esc(log.n)} benar` : 'Sudah didengar'}</span>` : ''}</span></span></a>`;
    };
    $('#slist').innerHTML = `<p class="muted intro">Dengarkan per kalimat tanpa teks, lalu jawab soalnya. Teks bisa dibuka kapan saja.</p>
      ${babs.length ? `<h2 class="sec">Cerita per bab <small class="muted">${babs.length}</small></h2><div class="rlist">${babs.map((p) => item(p, babNo(p))).join('')}</div>` : ''}
      ${extra.length ? `<h2 class="sec"${babs.length ? ' style="margin-top:24px"' : ''}>Bacaan tambahan</h2><div class="rlist">${extra.map((p) => item(p)).join('')}</div>` : ''}
      ${babs.length + extra.length ? '' : '<p class="muted">Cerita belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.</p>'}`;
  });
}

function dengarView(_, rawId) {
  const id = decodeURIComponent(rawId || '');
  app.innerHTML = `${top('Simak cerita', { back: '#simak' })}<div class="page"><p class="muted wait">Memuat cerita…</p></div>`;
  return Promise.all([loadReadings(), dictReady]).then(([all]) => {
    if (location.hash !== `#dengarp/${rawId}`) return;
    const own = myReads().find((o) => o.id === id);
    const p = own ? ownPassage(own) : all.find((x) => x.id === id);
    if (!p) { location.replace('#simak'); return; }
    readyVoices(p.id);
    renderListen(p, all);
  });
}

const LISTEN_SHOW = [['none', 'Tutup'], ['hz', 'Hanzi'], ['py', '+ Pinyin'], ['tr', '+ Arti']];
const LISTEN_RATE = [['0.6', 'Lambat'], ['0.8', 'Sedang'], ['1', 'Normal']];

function renderListen(p, all) {
  const ss = storySentences(p);
  const order = p.own ? [] : [...all.filter((x) => x.lv === p.lv && x.bab).sort((a, b) => a.id.localeCompare(b.id)), ...all.filter((x) => x.lv === p.lv && !x.bab)];
  const next = order[order.findIndex((x) => x.id === p.id) + 1];
  const qs = p.q.map((q) => ({ ...q, order: shuffle(q.o.map((_, k) => k)) }));
  const answers = [];
  // at: the sentence highlighted (playing, or the last one played); done: it was heard to the end.
  let at = 0; let done = false; let started = false; let playing = false; let run = 0;
  const show = () => S.set.listenShow || 'none';
  const rate = () => Number(S.set.listenRate) || 0.8;
  const seg = (name, cur, opts, label) => `<div class="lopt"><span class="lab" id="${name}-l">${label}</span><div class="seg" role="radiogroup" aria-labelledby="${name}-l">${opts.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}" ${String(cur) === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>`;
  const line = (s, i) => {
    const m = show();
    const body = m === 'none' ? `<span class="lhide">Kalimat ${i + 1}</span>`
      : m === 'hz' ? `<span class="sent hz" lang="zh-CN">${s.words.map(([w, p]) => (isWord([w]) ? `<span class="u" data-z="${esc(w)}">${esc(zh(w, p))}</span>` : esc(w))).join('')}</span>`
        : `${sentHtml(s.words)}${m === 'tr' && s.tr ? `<span class="m">${esc(s.tr)}</span>` : ''}`;
    const head = s.text !== undefined && s.text !== ss[i - 1]?.text ? p.tx[s.text] : null;
    const by = m !== 'none' && s.by && (head || s.para !== ss[i - 1].para) ? `<b class="by">${esc(zh(s.by))}</b>` : '';
    return `${head ? `<li class="thead"><h2 class="tno"><span class="cno" aria-hidden="true">${s.text + 1}</span><span><span class="hz">${esc(zh(head.t))}</span><small>${esc(head.ti)}</small></span></h2></li>` : ''}<li class="${i && !head && s.para !== ss[i - 1].para ? 'pnew' : ''}"><button type="button" class="lrow${i === at && started ? ' now' : ''}" data-i="${i}" aria-label="Putar kalimat ${i + 1}">${by}${body}</button></li>`;
  };
  const paint = () => {
    $('#ltrans').innerHTML = ss.map(line).join('');
    $('#ltrans').classList.toggle('hidden-text', show() === 'none');
    mark();
  };
  const mark = () => {
    $$('#ltrans .lrow').forEach((b) => b.classList.toggle('now', started && Number(b.dataset.i) === at));
    $('#lpos').textContent = started ? `Kalimat ${at + 1} dari ${ss.length}` : `${ss.length} kalimat`;
    $('#lbar').style.width = `${started ? ((at + (done ? 1 : 0)) / ss.length) * 100 : 0}%`;
    $('#lplay').innerHTML = playing ? `${icon('pause')}<span>Jeda</span>` : `${icon('play')}<span>${!started ? 'Mulai' : done && at === ss.length - 1 ? 'Ulang dari awal' : 'Putar'}</span>`;
    $('#lplay').setAttribute('aria-pressed', String(playing));
    if (started && show() !== 'none') $(`#ltrans .lrow[data-i="${at}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const stop = () => { run++; playing = false; stopSpeech(); mark(); };
  const play = async (from, once = false) => {
    const my = ++run;
    stopSpeech();
    started = true; playing = true; at = Math.max(0, Math.min(ss.length - 1, from)); done = false;
    mark();
    for (;;) {
      await saySentence(ss[at].zh, ss[at].words, rate(), ss[at]);
      if (my !== run) return;
      done = true;
      if (once || S.set.listenStep || at === ss.length - 1) {
        playing = false;
        if (at === ss.length - 1 && !once && !listenLog()[p.id]) { listenLog()[p.id] = { at: Date.now(), score: 0, n: 0 }; studied(); save(); }
        mark();
        return;
      }
      const gap = ss[at + 1].text !== ss[at].text ? 1600 : ss[at + 1].para === ss[at].para || ss[at].by ? 350 : 900;
      await new Promise((ok) => setTimeout(ok, gap));
      if (my !== run) return;
      at++; done = false;
      mark();
    }
  };
  cleanup = () => { run++; stopSpeech(); document.removeEventListener('keydown', keys); };
  const keys = (e) => {
    if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); $('#lplay').click(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); $('#lprev').click(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); $('#lnext').click(); }
    else if (e.key === 'r') $('#lrep').click();
  };
  document.addEventListener('keydown', keys);
  const log = listenLog()[p.id];
  app.innerHTML = `${top(p.t, { back: p.own ? '#read/saya' : `#simak/${p.lv}`, kicker: p.own ? 'Simak · Bacaan saya' : `Simak · HSK ${p.lv} · ${p.ti}` })}
  <div class="page listen">
    <div class="lplayer">
      <div class="lmeta"><span id="lpos"></span><span class="muted">Spasi: putar/jeda · ←/→: kalimat</span></div>
      <div class="progress"><i id="lbar"></i></div>
      <div class="lctl">
        <button type="button" class="icon plain" id="lprev" aria-label="Kalimat sebelumnya">${icon('left')}</button>
        <button type="button" class="icon plain" id="lrep" aria-label="Ulangi kalimat ini">${icon('undo')}</button>
        <button type="button" class="btn primary lplay" id="lplay"></button>
        <button type="button" class="icon plain" id="lnext" aria-label="Kalimat berikutnya">${icon('right')}</button>
      </div>
    </div>
    ${seg('lshow', show(), LISTEN_SHOW, 'Teks')}
    ${seg('lrate', String(rate()), LISTEN_RATE, 'Kecepatan')}
    <div class="set-group"><label class="set-row" for="lstepc"><span class="txt"><b>Berhenti setiap kalimat</b><small>Untuk menirukan (shadowing) atau menulis ulang yang didengar.</small></span><input type="checkbox" class="tg" id="lstepc" ${S.set.listenStep ? 'checked' : ''}></label></div>
    <ol class="ltrans" id="ltrans"></ol>
    ${qs.length ? `<div class="sec"><h2>Pertanyaan pemahaman</h2><p class="muted" style="margin-bottom:10px">Coba jawab sebelum membuka teks.</p>${qs.map((q, k) => `<fieldset class="rq" data-k="${k}"><legend>${k + 1}. ${esc(q.q)}</legend>
      <div class="opts">${q.order.map((o) => `<button type="button" class="opt" data-o="${o}">${esc(q.o[o])}</button>`).join('')}</div></fieldset>`).join('')}
      <div id="lres" class="rres" aria-live="polite">${log?.n ? `<p class="muted">Hasil terakhir: ${esc(log.score)} dari ${esc(log.n)} benar.</p>` : ''}</div></div>` : ''}
    <div class="row" style="margin-top:14px">${p.own ? '' : `<a class="btn" href="#readp/${esc(p.id)}">${icon('read')} Buka di Bacaan</a>`}
      ${next ? `<a class="btn grow" href="#dengarp/${esc(next.id)}"><span>Berikutnya: <span class="hz">${esc(zh(next.t))}</span></span> ${icon('right')}</a>` : ''}</div>
  </div>`;
  underHead($('.lplayer'));
  paint();
  $('#lplay').addEventListener('click', () => {
    if (playing) { stop(); return; }
    if (!started || (done && at === ss.length - 1)) play(0);
    else play(done ? at + 1 : at);
  });
  $('#lprev').addEventListener('click', () => play(started ? at - 1 : 0));
  $('#lnext').addEventListener('click', () => play(started ? at + 1 : 0));
  $('#lrep').addEventListener('click', () => play(at, true));
  $('#ltrans').addEventListener('click', (e) => { const b = e.target.closest('.lrow'); if (b) play(Number(b.dataset.i)); });
  $('#lstepc').addEventListener('change', (e) => { S.set.listenStep = e.target.checked; save(); });
  $$('input[name=lshow]').forEach((r) => r.addEventListener('change', () => { S.set.listenShow = r.value; save(); paint(); }));
  $$('input[name=lrate]').forEach((r) => r.addEventListener('change', () => { S.set.listenRate = Number(r.value); save(); }));
  $$('.rq').forEach((f) => f.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
    const k = Number(f.dataset.k);
    if (answers[k] !== undefined) return;
    answers[k] = Number(b.dataset.o) === qs[k].a;
    f.querySelectorAll('.opt').forEach((x) => { x.disabled = true; if (Number(x.dataset.o) === qs[k].a) x.classList.add('right'); });
    if (!answers[k]) b.classList.add('wrong');
    if (answers.filter((x) => x !== undefined).length === qs.length) {
      const score = answers.filter(Boolean).length;
      listenLog()[p.id] = { at: Date.now(), score, n: qs.length };
      studied(score, qs.length); save();
      $('#lres').innerHTML = scoreHtml(`${score}/${qs.length}`, score === qs.length ? 'Semua jawaban benar!' : 'Cerita selesai', score === qs.length ? 'Pendengaran Anda sudah menangkap isi cerita.' : 'Buka teksnya dan dengarkan lagi bagian yang terlewat.', (score / qs.length) * 100, { cls: 'small' });
    }
  })));
}

function artikView(_, raw) {
  const lv = practLv(raw);
  app.innerHTML = `${top('Arti kalimat', { kicker: `HSK ${lv}`, back: `#latihan/${lv}` })}<div class="page study"><div id="stage"><p class="muted wait">Memuat kalimat…</p></div></div>`;
  return withSentences(lv, raw, 'artik', (list) => {
    let qs = []; let i = 0; let results = []; let pick = null;
    const keys = (e) => { if (/^[1-4]$/.test(e.key) && pick) pick(Number(e.key) - 1); };
    document.addEventListener('keydown', keys);
    cleanup = () => { stopSpeech(); document.removeEventListener('keydown', keys); };
    const start = (only) => { qs = shuffle(only || list).slice(0, PRACT_ROUND); i = 0; results = []; ask1(); };
    const ask1 = () => {
      if (i >= qs.length) { pick = null; sentDone(results, start, `#latihan/${lv}`); return; }
      const s = qs[i];
      const { opts, a } = meaningChoices(s, list);
      const right = results.filter((r) => r.ok).length;
      $('#stage').innerHTML = `${drillHead(i, qs.length, right)}<div class="q">
        <div class="prompt"><span class="label">Dengarkan kalimat, lalu pilih artinya</span>
          <div class="row" style="justify-content:center"><button type="button" class="btn primary big-say" id="play">${icon('sound')} Putar</button><button type="button" class="btn" id="slow">Pelan</button></div></div>
        <div class="opts one">${opts.map((o, k) => `<button type="button" class="opt" data-k="${k}"><kbd>${k + 1}</kbd><span>${esc(o)}</span></button>`).join('')}</div>
        <div id="fb"></div></div>`;
      $('#play').addEventListener('click', () => saySentence(s.zh, s.words, 0, s));
      $('#slow').addEventListener('click', () => saySentence(s.zh, s.words, 0.5, s));
      saySentence(s.zh, s.words, 0, s);
      pick = (k) => {
        if (k >= opts.length) return;
        pick = null;
        const ok = k === a;
        $$('#stage .opt').forEach((b) => { b.disabled = true; const n = Number(b.dataset.k); if (n === a) b.classList.add('right'); else if (n === k) b.classList.add('wrong'); });
        results.push({ s, ok });
        studied(ok ? 1 : 0, 1); save();
        $('#fb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">${ok ? 'Benar!' : 'Belum tepat.'}</div>${sentAnswer(s)}
          <div class="row" style="margin-top:10px"><button type="button" class="btn primary grow" id="cont">Lanjut</button></div>`;
        $('#cont').addEventListener('click', () => { i++; ask1(); });
        $('#cont').focus();
      };
      $$('#stage .opt').forEach((b) => b.addEventListener('click', () => pick?.(Number(b.dataset.k))));
    };
    start();
  });
}

/* ---------- tone pairs and tone sandhi (lib/nada.js) ---------- */

const NADA_ROUND = 10;
const TONE_NAME = { 1: 'datar', 2: 'naik', 3: 'turun-naik', 4: 'turun', 5: 'ringan' };
/** The HSK words of levels 1 to `lv`, so a low level still has enough to drill. */
const wordsUpTo = (lv) => [1, 2, 3, 4, 5, 6].filter((k) => k <= lv).flatMap((k) => levelWords(WORDS, k));
const pairHtml = (pair) => `<b>${[...pair].map((t) => `<span class="t${t}">${t === '5' ? 'ringan' : t}</span>`).join(' + ')}</b><small>${[...pair].map((t) => TONE_NAME[t]).join(' · ')}</small>`;
const upTo = (lv) => (lv === 1 ? 'HSK 1' : `HSK 1–${lv}`);

/** Runs `run()` once the word list is loaded and the page is still `name/raw`. */
function withWords(name, raw, run) {
  return dictReady.then(() => {
    const [now, nowRaw] = location.hash.replace(/^#\/?/, '').split('/');
    if (now !== name || nowRaw !== raw) return;
    run();
  });
}

/** Results of a word round: score, the words to repeat, and what to do next. */
function wordDone(results, again, back, extra = '') {
  const right = results.filter((r) => r.ok).length;
  const pct = Math.round((right / results.length) * 100);
  const wrong = results.filter((r) => !r.ok);
  $('#stage').innerHTML = `${scoreHtml(`${pct}%`, `${right} dari ${results.length} benar`, pct === 100 ? 'Sempurna.' : pct >= 75 ? 'Bagus, sedikit lagi sempurna.' : 'Dengarkan lagi kata yang salah, lalu coba ronde baru.', pct)}
    ${extra}
    ${wrong.length ? `<div class="sec"><h2>Perlu diulang (${wrong.length})</h2><ul class="slist">${wrong.map((r) => `<li><div><span class="hz" style="font-size:22px">${esc(zh(r.w.h, r.w.p))}</span> ${py(r.w.p)}</div><div class="m">${esc(r.w.m)}${r.note ? ` · ${esc(r.note)}` : ''}</div>${sayBtn(r.w.h, 'icon plain', r.w.p)}</li>`).join('')}</ul></div>` : ''}
    <div class="row"><button type="button" class="btn primary" id="again">Ronde baru</button>${wrong.length ? '<button type="button" class="btn" id="redo">Ulangi yang salah</button>' : ''}<a class="btn ghost" href="${back}">Selesai</a></div>`;
  $('#again').addEventListener('click', () => again());
  $('#redo')?.addEventListener('click', () => again(wrong.map((r) => r.q)));
  fromTop();
}

/**
 * A multiple-choice round. `all()` gives the questions of a new round; `show(q)` returns
 * { prompt, opts (html), a, one, bind, why, note(k), after(ok) }; `done(results, again)` ends it.
 */
function choiceRound(all, show, done) {
  let qs = []; let i = 0; let results = []; let pick = null;
  const keys = (e) => {
    if (e.target.matches('input, textarea')) return;
    if (/^[1-4]$/.test(e.key) && pick) pick(Number(e.key) - 1);
    if (e.key === ' ' && $('#play')) { e.preventDefault(); $('#play').click(); }
  };
  document.addEventListener('keydown', keys);
  cleanup = () => { stopSpeech(); document.removeEventListener('keydown', keys); };
  const start = (only) => { qs = only ? shuffle(only) : all(); i = 0; results = []; ask1(); };
  const ask1 = () => {
    if (i >= qs.length) { pick = null; done(results, start); return; }
    const q = qs[i];
    const v = show(q);
    const right = results.filter((r) => r.ok).length;
    $('#stage').innerHTML = `${drillHead(i, qs.length, right)}<div class="q">
      <div class="prompt">${v.prompt}</div>
      <div class="opts${v.one ? ' one' : ''}">${v.opts.map((o, k) => `<button type="button" class="opt" data-k="${k}"><kbd>${k + 1}</kbd><span>${o}</span></button>`).join('')}</div>
      <div id="fb"></div></div>`;
    v.bind?.();
    pick = (k) => {
      if (k >= v.opts.length) return;
      pick = null;
      const ok = k === v.a;
      $$('#stage .opt').forEach((b) => { b.disabled = true; const n = Number(b.dataset.k); if (n === v.a) b.classList.add('right'); else if (n === k) b.classList.add('wrong'); });
      results.push({ q, w: q.w, ok, note: ok ? '' : v.note?.(k) });
      studied(ok ? 1 : 0, 1);
      v.after?.(ok);
      save();
      $('#fb').innerHTML = `<div class="feedback ${ok ? 'ok' : 'bad'}">${ok ? 'Benar!' : 'Belum tepat.'}
        <span class="ans"><span class="hz" style="font-size:22px">${esc(zh(q.w.h, q.w.p))}</span> ${py(q.w.p)}: ${esc(q.w.m)}</span>${v.why ? `<span class="why">${esc(v.why)}</span>` : ''}</div>
        <div class="row" style="margin-top:10px"><button type="button" class="btn" id="again1">${icon('sound')} Dengar lagi</button><button type="button" class="btn primary grow" id="cont">Lanjut</button></div>`;
      say(q.w.h, q.w.p);
      $('#again1').addEventListener('click', () => say(q.w.h, q.w.p));
      $('#cont').addEventListener('click', () => { i++; ask1(); });
      $('#cont').focus();
    };
    $$('#stage .opt').forEach((b) => b.addEventListener('click', () => pick?.(Number(b.dataset.k))));
  };
  start();
}

function pasnadaView(_, raw) {
  const lv = practLv(raw);
  const back = `#latihan/${lv}`;
  app.innerHTML = `${top('Pasangan nada', { kicker: upTo(lv), back })}<div class="page study"><div id="stage"><p class="muted wait">Memuat kamus…</p></div></div>`;
  return withWords('pasnada', raw, () => {
    const items = pairItems(wordsUpTo(lv));
    if (items.length < 4) { $('#stage').innerHTML = '<p class="muted">Kamus belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.</p>'; return; }
    const stats = (S.tonePairs ||= {});
    // Pairs often missed before come up more often: up to half the round is drawn from them.
    const round = () => {
      const weak = new Set(Object.entries(stats).filter(([, [ok, n]]) => n >= 2 && ok / n < 0.8).map(([p]) => p));
      const fromWeak = shuffle(items.filter((x) => weak.has(x.pair))).slice(0, NADA_ROUND / 2);
      const used = new Set(fromWeak.map((x) => x.w.h));
      return shuffle([...fromWeak, ...shuffle(items.filter((x) => !used.has(x.w.h))).slice(0, NADA_ROUND - fromWeak.length)]);
    };
    choiceRound(round, (q) => {
      const { opts, a } = pairChoices(q.pair);
      return {
        prompt: `<span class="label">Dengarkan kata ini, lalu pilih pasangan nadanya</span>${playBtns(q.w)}`,
        opts: opts.map(pairHtml),
        a,
        bind: () => { bindPlay(q.w); say(q.w.h, q.w.p); },
        why: q.pair === '33' ? 'Ditulis 3 + 3, tetapi diucapkan seperti 2 + 3.' : '',
        note: (k) => `pilihan Anda ${pairLabel(opts[k])}`,
        after: (ok) => { const s = stats[q.pair] || [0, 0]; stats[q.pair] = [s[0] + (ok ? 1 : 0), s[1] + 1]; },
      };
    }, (results, again) => {
      const weak = Object.entries(stats).filter(([, [ok, n]]) => n >= 3 && ok < n).sort((x, y) => x[1][0] / x[1][1] - y[1][0] / y[1][1]).slice(0, 4);
      const extra = weak.length ? `<div class="sec"><h2>Pasangan yang paling sering salah</h2><ul class="slist">${weak.map(([p, [ok, n]]) => `<li class="pairstat">${pairHtml(p)}<span class="muted">${Math.round((ok / n) * 100)}% benar dari ${n}</span></li>`).join('')}</ul><p class="muted" style="font-size:13px">Pasangan ini muncul lebih sering di ronde berikutnya.</p></div>` : '';
      wordDone(results, again, back, extra);
    });
  });
}

const SANDHI_ASK = {
  t3: (q) => `Ditulis <b>${esc(q.written)}</b>. Bagaimana diucapkan?`,
  bu: () => 'Bagaimana <span class="hz">不</span> diucapkan di kata ini?',
  yi: () => 'Bagaimana <span class="hz">一</span> diucapkan di kata ini?',
};
function sandhiView(_, raw) {
  const lv = practLv(raw);
  const back = `#latihan/${lv}`;
  app.innerHTML = `${top('Perubahan nada', { kicker: upTo(lv), back })}<div class="page study"><div id="stage"><p class="muted wait">Memuat kamus…</p></div></div>`;
  return withWords('sandhi', raw, () => {
    const items = sandhiItems(wordsUpTo(lv));
    if (items.length < 3) { $('#stage').innerHTML = '<p class="muted">Kamus belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.</p>'; return; }
    choiceRound(() => sandhiRound(items, NADA_ROUND), (q) => {
      const { opts, a } = shuffled(q);
      return {
        prompt: `<span class="label">${SANDHI_ASK[q.kind](q)}</span><div class="hz" style="font-size:44px">${esc(zh(q.w.h, q.w.p))}</div><div class="muted" style="font-weight:600">${esc(q.w.m)}</div>`,
        opts: opts.map((o) => `<span class="pyopt">${py(o)}</span>`),
        a,
        one: true,
        why: q.why,
        note: (k) => `pilihan Anda ${opts[k]}`,
      };
    }, (results, again) => wordDone(results, again, back, '<p class="muted intro">Aturan singkat: dua nada 3 berurutan, nada 3 pertama dibaca nada 2. <span class="hz">不</span> dibaca bú sebelum nada 4. <span class="hz">一</span> dibaca yí sebelum nada 4, yì sebelum nada 1, 2, dan 3.</p>'));
  });
}

/* ---------- measure words (lib/measure.js, data in measure.json) ---------- */

let MEASURE = null;
const loadMeasure = () => MEASURE || (MEASURE = fetch('measure.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((d) => { if (!d) MEASURE = null; return d; }));
/** The meaning of `h` read as `p`, from the word list. */
const meaningOf = (h, p) => { const list = DICT?.get(h) || []; return (list.find((x) => x[0] === p) || list[0])?.[1] || ''; };

function liangView(_, raw) {
  const lv = practLv(raw);
  const back = `#latihan/${lv}`;
  app.innerHTML = `${top('Kata penggolong', { kicker: upTo(lv), back })}<div class="page study"><div id="stage"><p class="muted wait">Memuat data…</p></div></div>`;
  return Promise.all([loadMeasure(), dictReady]).then(([data]) => {
    const [now, nowRaw] = location.hash.replace(/^#\/?/, '').split('/');
    if (now !== 'liang' || nowRaw !== raw) return;
    const items = measureItems(data, lv);
    if (items.length < 4) { $('#stage').innerHTML = '<p class="muted">Data kata penggolong belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.</p>'; return; }
    const ask = (item) => {
      const q = measureQuestion(item, data);
      const clPy = data.py[q.cl];
      // The whole phrase is what is shown and said afterwards: 一本书 yì běn shū.
      q.w = { h: `一${q.cl}${item.h}`, p: `${yiWith(clPy)} ${clPy} ${item.p}`, m: meaningOf(item.h, item.p) };
      return q;
    };
    choiceRound(() => shuffle(items).slice(0, NADA_ROUND).map(ask), (q) => ({
      prompt: `<span class="label">Pilih kata penggolong yang tepat</span><div class="hz liangq">一<span class="gap"></span>${esc(q.item.h)}</div><div class="muted" style="font-weight:600">${py(q.item.p)} · ${esc(q.w.m)}</div>`,
      opts: q.opts.map((c) => `<span class="hz liangopt">${esc(zh(c, data.py[c]))}</span> ${esc(data.py[c])}`),
      a: q.a,
      why: `${q.cl} ${data.py[q.cl]}: ${CL_INFO[q.cl]}.${q.also.length ? ` Juga bisa: ${q.also.join(', ')}.` : ''}`,
      note: (k) => `pilihan Anda ${q.opts[k]}`,
    }), (results, again) => wordDone(results, again, back, '<p class="muted intro">Kata penggolong diambil dari catatan CC-CEDICT. 个 bisa dipakai untuk banyak kata benda dalam percakapan, tetapi tidak ditanyakan di sini.</p>'));
  });
}

function ujianView(_, raw) {
  const lv = practLv(raw);
  app.innerHTML = `${top(`Kuis kosakata HSK ${lv}`, { kicker: 'Latihan', back: `#latihan/${lv}` })}<div class="page study"><div id="stage"><p class="muted wait">Memuat kamus…</p></div></div>`;
  let timer = null;
  return dictReady.then(() => {
    const [now, nowRaw] = location.hash.replace(/^#\/?/, '').split('/');
    if (now !== 'ujian' || nowRaw !== raw) return;
    const best = (S.exams || {})[lv];
    const intro = () => {
      clearInterval(timer);
      const row = (k, v) => `<tr><td>${k}</td><td><b>${v}</b></td></tr>`;
      $('#stage').innerHTML = `<div class="q">
        <table class="fmt"><tbody>${row('Soal', EXAM_SIZE)}${row('Waktu', `${EXAM_SECONDS / 60} menit`)}${row('Nilai lulus', PASS)}</tbody></table>
        <p>Jawaban tidak bisa diubah.</p>
        ${best ? `<p class="muted">Nilai terbaik ${esc(best.best)}, terakhir ${esc(best.last)}.</p>` : ''}
        <button type="button" class="btn primary wide" id="go">Mulai ujian</button></div>`;
      $('#go').addEventListener('click', run);
      $('#go').focus();
    };
    const run = () => {
      const qs = buildExam(WORDS, lv);
      if (qs.length < 4) { $('#stage').innerHTML = '<p class="muted">Kamus belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.</p>'; return; }
      const picks = [];
      const t0 = Date.now();
      let k = 0;
      const left = () => Math.max(0, EXAM_SECONDS - Math.floor((Date.now() - t0) / 1000));
      const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      const tick = () => {
        const s = left();
        const el = document.getElementById('clock');
        if (el) { el.textContent = clock(s); el.classList.toggle('low', s <= 60); }
        if (!s) finish();
      };
      const show = () => {
        if (k >= qs.length) { finish(); return; }
        const q = qs[k];
        const prompt = {
          hm: `<span class="label">Apa arti kata ini?</span><span class="hz big">${esc(zh(q.w.h, q.w.p))}</span>`,
          mh: `<span class="label">Pilih hanzi untuk arti ini</span><span class="mean">${esc(q.w.m)}</span>`,
          hp: `<span class="label">Pilih pinyin yang tepat</span><span class="hz big">${esc(zh(q.w.h, q.w.p))}</span>`,
          lh: `<span class="label">Dengarkan, lalu pilih kata yang Anda dengar</span><div class="row" style="justify-content:center"><button type="button" class="btn primary big-say" id="play">${icon('sound')} Putar</button></div>`,
        }[q.type];
        const label = (o) => (q.type === 'hm' ? esc(o.m) : q.type === 'hp' ? esc(o.p) : plainHz(o));
        $('#stage').innerHTML = `<div class="progress"><i style="width:${(k / qs.length) * 100}%"></i></div>
          <div class="lvl"><span>Soal <b>${k + 1}</b> dari ${qs.length}</span>·<span>Sisa waktu <b id="clock">${clock(left())}</b></span></div>
          <div class="q"><div class="prompt">${prompt}</div>
          <div class="opts">${q.opts.map((o, j) => `<button type="button" class="opt" data-j="${j}"><kbd>${j + 1}</kbd>${label(o)}</button>`).join('')}</div></div>`;
        if (q.type === 'lh') { $('#play').addEventListener('click', () => say(q.w.h, q.w.p)); say(q.w.h, q.w.p); }
        $$('.opt').forEach((b) => b.addEventListener('click', () => { picks[k] = Number(b.dataset.j); k++; show(); }));
      };
      let ended = false;
      guard = { msg: 'Keluar dari kuis ini? Jawaban Anda belum dinilai dan akan hilang.', dirty: () => picks.length > 0 && !ended };
      const finish = () => {
        if (ended) return;
        ended = true;
        clearInterval(timer);
        const g = grade(qs, picks);
        const used = Math.min(EXAM_SECONDS, Math.round((Date.now() - t0) / 1000));
        const ex = S.exams || (S.exams = {});
        ex[lv] = { best: Math.max(ex[lv]?.best || 0, g.pct), last: g.pct, at: Date.now() };
        studied(g.right, g.total); save();
        const wrong = qs.filter((q, j) => picks[j] !== q.answer);
        $('#stage').innerHTML = `${scoreHtml(g.pct, `${g.pass ? 'Lulus' : 'Belum lulus'}: ${g.right} dari ${g.total} benar`,
          `Waktu ${clock(used)}${picks.length < qs.length ? `, ${qs.length - picks.filter((x) => x !== undefined).length} soal tidak terjawab` : ''}. ${g.pass ? 'Kosakata tingkat ini sudah cukup Anda kuasai.' : `Nilai lulus ${PASS}. Pelajari kata di bawah, lalu coba lagi.`}`, g.pass ? 100 : 40)}
          ${wrong.length ? `<div class="sec"><h2>Jawaban yang salah (${wrong.length})</h2><ul class="terms">${wrong.map((q) => `<li><a class="wrow" href="${wordHref(q.w.h)}"><span class="h">${hz(q.w)}</span><span class="p">${py(q.w.p)}</span><div class="m">${esc(q.w.m)}</div></a>${sayBtn(q.w.h, undefined, q.w.p)}</li>`).join('')}</ul>
            <button type="button" class="btn wide" id="xdeck" style="margin-top:12px">${icon('cards')} Buat set kartu dari kata yang salah</button></div>` : ''}
          <div class="row"><button type="button" class="btn primary" id="again">Ujian baru</button><a class="btn ghost" href="#latihan/${lv}">Selesai</a></div>`;
        $('#again').addEventListener('click', run);
        window.scrollTo(0, 0);
        $('#xdeck')?.addEventListener('click', () => {
          const deck = makeDeck(`Kuis HSK ${lv}: kata yang salah`, wrong.map((q) => makeCard({ h: q.w.h, p: q.w.p, m: q.w.m })), { desc: `Kata yang salah dijawab pada kuis kosakata HSK ${lv}.` });
          S.decks.unshift(deck); save(); wordsChanged();
          location.hash = `#deck/${deck.id}`;
        });
      };
      timer = setInterval(tick, 1000);
      show();
    };
    intro();
  });
  const keys = (e) => {
    if (e.target.matches('input, textarea')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 4) $$('.opt')[n - 1]?.click();
    if (e.key === ' ') { e.preventDefault(); $('#play')?.click(); }
  };
  document.addEventListener('keydown', keys);
  cleanup = () => { clearInterval(timer); document.removeEventListener('keydown', keys); };
}

/* ---------- simulasi ujian HSK 3.0: full mock exam, graded when handed in ---------- */

const MOCK_PLAYS = 2; // each recording plays at most twice, as in the exam
const secName = (k) => SECTIONS[k];
const hzRuby = (words, show, gap) => words.map(([w, p], k) => (k === gap ? '<span class="gap">＿＿＿</span>' : isWord([w]) && show ? `<ruby>${esc(w)}<rt><span>${esc(p)}</span></rt></ruby>` : markOf(w))).join('');
const typeLabel = {
  lw: 'Dengarkan, lalu pilih kata yang Anda dengar.',
  ltf: 'Dengarkan kalimat. Apakah pernyataan di bawah sesuai dengan isinya?',
  lsm: 'Dengarkan kalimat, lalu pilih artinya.',
  lpq: 'Dengarkan teks, lalu jawab pertanyaannya.',
  rvoc: 'Pilih arti kata ini.',
  rblank: 'Pilih kata yang tepat untuk mengisi bagian kosong. Setiap kata di daftar dipakai satu kali.',
  rsm: 'Pilih arti kalimat ini.',
  rpq: 'Baca teks, lalu jawab pertanyaannya.',
  wo: 'Susun kata-kata ini menjadi kalimat yang sesuai dengan terjemahannya.',
  wh: 'Tulis hanzi untuk kata yang ditulis dalam pinyin.',
};

function mockView(_, raw) {
  const lv = practLv(raw);
  const run = S.mockRun && S.mockRun.mock.lv === lv ? S.mockRun : null;
  app.innerHTML = `${top(`Simulasi HSK ${lv}`, { kicker: 'HSK 3.0', back: `#latihan/${lv}` })}<div class="page study"><div id="stage"><p class="muted wait">Memuat soal…</p></div></div>`;
  let timer = null;
  const keys = (e) => {
    if (e.target.matches('input, textarea')) return;
    const n = Number(e.key);
    if (n >= 1 && n <= 6) $$('#stage .opt')[n - 1]?.click();
    if (e.key === 'ArrowRight') $('#next')?.click();
    if (e.key === 'ArrowLeft') $('#prev')?.click();
  };
  document.addEventListener('keydown', keys);
  cleanup = () => { clearInterval(timer); document.removeEventListener('keydown', keys); };
  return Promise.all([dictReady, loadReadings()]).then(([, all]) => {
    const [now, nowRaw] = location.hash.replace(/^#\/?/, '').split('/');
    if (now !== 'simulasi' || nowRaw !== raw) return;
    if (run) exam(run); else intro(all);
  });

  function intro(all) {
    const f = MOCK_FORMAT[lv];
    const hist = (S.mocks || {})[lv] || [];
    const row = (k) => (f[k] ? `<tr><td>${secName(k)}</td><td>${f[k]} soal</td></tr>` : '');
    $('#stage').innerHTML = `<div class="q">
      <table class="fmt"><tbody>${row('L')}${row('R')}${row('W')}<tr><td><b>Jumlah</b></td><td><b>${f.L + f.R + f.W} soal · ${f.min} menit</b></td></tr></tbody></table>
      <p>Jawaban bisa diubah sampai Anda menekan <b>Kumpulkan</b>. Rekaman diputar paling banyak ${MOCK_PLAYS} kali.</p>
      <p class="muted" style="font-size:14px">Format soal mengikuti HSK 3.0; waktu dan batas lulus ${MOCK_PASS}% perkiraan. Soal dibuat dari kosakata aplikasi ini, bukan soal ujian asli.${lv >= 5 ? ' Karangan HSK 5–6 diganti menyusun kalimat panjang, karena karangan tidak bisa dinilai otomatis.' : ''}</p>
      <button type="button" class="btn primary wide" id="go">Mulai simulasi</button>
      ${S.mockLast?.mock.lv === lv ? '<button type="button" class="btn wide" id="lastrev" style="margin-top:8px">Lihat pembahasan simulasi terakhir</button>' : ''}</div>
      ${hist.length ? `<div class="sec"><h2>Riwayat</h2><ul class="terms">${hist.map((h) => `<li><div><b>${esc(h.total)}/${esc(h.max)}</b> ${h.pass ? '<span class="tag ok">Lulus</span>' : '<span class="tag">Belum lulus</span>'}<div class="m">${new Date(h.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} · ${Object.entries(h.secs).map(([k, s]) => `${secName(k)} ${esc(s)}`).join(' · ')}</div></div></li>`).join('')}</ul></div>` : ''}`;
    $('#go').addEventListener('click', () => {
      const mock = buildMock({ words: WORDS, readings: all, lv });
      S.mockRun = { mock, answers: [], plays: [], k: 0, t0: Date.now() };
      saveQuiet();
      exam(S.mockRun);
    });
    $('#lastrev')?.addEventListener('click', () => result(S.mockLast.mock, S.mockLast.answers, S.mockLast.used, false));
  }

  function exam(r) {
    const { mock } = r;
    const qs = mock.qs;
    qs.forEach((q) => { if (q.type === 'lpq') readyVoices(q.pid.replace(/\/.*/, '')); });
    const end = r.t0 + mock.min * 60_000;
    const clock = () => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    const answered = (k) => { const a = r.answers[k]; return a !== undefined && a !== null && a !== '' && !(Array.isArray(a) && !a.length); };
    clearInterval(timer);
    timer = setInterval(() => {
      const el = document.getElementById('clock');
      if (el) { el.textContent = clock(); el.classList.toggle('low', end - Date.now() < 5 * 60_000); }
      if (Date.now() >= end) { clearInterval(timer); toast('Waktu habis. Jawaban dikumpulkan.'); submit(); }
    }, 1000);
    const keep = () => saveQuiet();
    const submit = () => {
      clearInterval(timer);
      const used = Math.min(mock.min * 60, Math.round((Date.now() - r.t0) / 1000));
      S.mockRun = null;
      S.mockLast = { mock, answers: r.answers, used };
      result(mock, r.answers, used, true);
    };
    const draw = () => {
      const k = r.k;
      const q = qs[k];
      const inSec = qs.filter((x) => x.sec === q.sec);
      const n = inSec.indexOf(q) + 1;
      const a = r.answers[k];
      const py = lv <= 2; // HSK 1–2 papers print pinyin over the hanzi
      const plays = r.plays[k] || 0;
      const audio = q.audio || q.type === 'lpq' ? `<div class="row" style="justify-content:center"><button type="button" class="btn primary big-say" id="play" ${plays >= MOCK_PLAYS ? 'disabled' : ''}>${icon('sound')} Putar${plays ? ` (sisa ${MOCK_PLAYS - plays})` : ''}</button></div>` : '';
      let body = '';
      if (q.type === 'lw' || q.type === 'ltf' || q.type === 'lsm' || q.type === 'lpq' || q.type === 'rvoc' || q.type === 'rsm' || q.type === 'rpq' || q.type === 'rblank') {
        let prompt = '';
        if (q.type === 'ltf') prompt = `<p class="stmt">${esc(q.statement)}</p>`;
        if (q.type === 'lpq' || q.type === 'rpq') prompt = `${q.type === 'rpq' ? `<article class="mtext hz" lang="zh-CN"><h3>${esc(q.title)}</h3>${q.ps.map((para, j) => `<p>${q.says ? `<b class="by">${esc(q.says[j])}</b>` : ''}${para.map((s) => hzRuby(s[1], py)).join('')}</p>`).join('')}</article>` : ''}<p class="stmt">${esc(q.q)}</p>`;
        if (q.type === 'rvoc') prompt = `<span class="hz big">${py ? `<ruby>${esc(q.w.h)}<rt><span>${esc(q.w.p)}</span></rt></ruby>` : esc(q.w.h)}</span>`;
        if (q.type === 'rsm' || q.type === 'rblank') prompt = `<p class="sent hz" lang="zh-CN">${hzRuby(q.s.words, py, q.type === 'rblank' ? q.gap : -1)}</p>`;
        const label = (o) => (q.type === 'lw' ? plainHz(o) : q.type === 'rblank' ? `<span class="hz">${esc(o)}</span>` : esc(o));
        body = `${prompt}<div class="opts">${q.opts.map((o, j) => `<button type="button" class="opt${a === j ? ' picked' : ''}" data-j="${j}" aria-pressed="${a === j}"><kbd>${String.fromCharCode(65 + j)}</kbd>${label(o)}</button>`).join('')}</div>`;
      } else if (q.type === 'wo') {
        const picked = Array.isArray(a) ? a : [];
        const left = [...q.tiles];
        for (const w of picked) { const i = left.findIndex((t) => t.w === w); if (i >= 0) left.splice(i, 1); }
        // The translation pins down one order (医院旁边的药店 and 药店旁边的医院 are both Chinese).
        body = `<p class="trq">${esc(q.s.tr)}</p><div class="build" id="build">${picked.length ? picked.map((w, j) => `<button type="button" class="wtile hz" data-j="${j}">${esc(w)}</button>`).join('') : '<span class="muted">Ketuk kata di bawah sesuai urutan.</span>'}</div>
          <div class="bank">${left.map((t) => `<button type="button" class="wtile hz" data-w="${esc(t.w)}">${esc(t.w)}</button>`).join('')}</div>`;
      } else if (q.type === 'wh') {
        body = `<p class="sent hz" lang="zh-CN">${q.s.words.map(([w], j) => (j === q.gap ? `<span class="gap">${esc(q.pinyin)}</span>` : esc(w))).join('')}</p>
          <div class="field"><label for="wh">Hanzi untuk <b>${esc(q.pinyin)}</b></label><div class="qrow"><input type="text" id="wh" lang="zh-CN" class="hz-in" autocomplete="off" value="${esc(a || '')}"><button type="button" class="btn" id="hw-toggle" aria-expanded="false" aria-controls="hw">${icon('pen')}<span>Tulis</span></button></div></div>
          <div id="hw" class="hw dock" hidden></div>`;
      }
      const done = qs.filter((_, j) => answered(j)).length;
      hwOff();
      $('#stage').innerHTML = `<div class="mockbar"><span><b>${secName(q.sec)}</b> · Soal ${n} dari ${inSec.length}</span><span>${icon('chart')} ${done}/${qs.length} dijawab</span><span class="clock">Sisa <b id="clock">${clock()}</b></span></div>
        <div class="progress"><i style="width:${(done / qs.length) * 100}%"></i></div>
        <div class="q"><div class="prompt"><span class="label">${typeLabel[q.type]}</span>${audio}</div>${body}</div>
        <div class="row mocknav"><button type="button" class="btn" id="prev" aria-label="Soal sebelumnya" ${k ? '' : 'disabled'}>${icon('left')}</button><button type="button" class="btn ghost" id="grid">Daftar soal</button>${k < qs.length - 1 ? `<button type="button" class="btn primary" id="next">Berikutnya</button>` : '<button type="button" class="btn primary" id="hand">Kumpulkan</button>'}</div>
        <div id="gridbox" hidden>${['L', 'R', 'W'].filter((s) => qs.some((x) => x.sec === s)).map((s) => `<h3 class="gridh">${secName(s)}</h3><div class="qgrid">${qs.map((x, j) => (x.sec === s ? `<button type="button" class="qn${answered(j) ? ' done' : ''}${j === k ? ' now' : ''}" data-go="${j}">${qs.filter((y, i) => y.sec === s && i <= j).length}</button>` : '')).join('')}</div>`).join('')}
          <button type="button" class="btn primary wide" id="hand2" style="margin-top:12px">Kumpulkan dan nilai</button></div>`;
      const go = (j) => { r.k = Math.max(0, Math.min(qs.length - 1, j)); keep(); window.scrollTo(0, 0); draw(); }; // draw() may scroll the buttons above the pad
      $('#prev').addEventListener('click', () => go(k - 1));
      $('#next')?.addEventListener('click', () => go(k + 1));
      $('#grid').addEventListener('click', () => { $('#gridbox').hidden = !$('#gridbox').hidden; });
      $$('[data-go]').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.go))));
      const hand = async () => {
        const left = qs.length - done;
        if (!(await ask(left ? `Masih ada ${left} soal yang belum dijawab. Kumpulkan sekarang?` : 'Kumpulkan jawaban dan lihat nilainya?', 'Kumpulkan'))) return;
        submit();
      };
      $('#hand')?.addEventListener('click', hand);
      $('#hand2').addEventListener('click', hand);
      $('#play')?.addEventListener('click', () => {
        if ((r.plays[k] || 0) >= MOCK_PLAYS) return;
        r.plays[k] = (r.plays[k] || 0) + 1; keep();
        if (q.type === 'lw') say(q.w.h, q.w.p); else if (q.type === 'lpq') sayText(q.ps, q.by); else saySentence(q.audio, null, 0, q.s);
        const b = $('#play');
        b.innerHTML = `${icon('sound')} Putar (sisa ${MOCK_PLAYS - r.plays[k]})`;
        b.disabled = r.plays[k] >= MOCK_PLAYS;
      });
      $$('#stage .opt').forEach((b) => b.addEventListener('click', () => { r.answers[k] = Number(b.dataset.j); keep(); draw(); }));
      $$('#stage .bank .wtile').forEach((b) => b.addEventListener('click', () => { r.answers[k] = [...(Array.isArray(a) ? a : []), b.dataset.w]; keep(); draw(); }));
      $$('#build .wtile').forEach((b) => b.addEventListener('click', () => { const list = [...a]; list.splice(Number(b.dataset.j), 1); r.answers[k] = list; keep(); draw(); }));
      $('#wh')?.addEventListener('input', (e) => { r.answers[k] = e.target.value; keep(); });
      if ($('#wh')) hwField($('#wh'), { backLabel: 'Hapus hanzi terakhir di kotak jawaban', keep: $('#stage .mocknav') });
    };
    draw();
  }

  function result(mock, answers, used, fresh) {
    hwOff();
    const g = gradeMock(mock, answers);
    if (fresh) {
      const right = Object.values(g.secs).reduce((x, s) => x + s.right, 0);
      studied(right, mock.qs.length);
      const all = S.mocks || (S.mocks = {});
      all[lv] = [{ at: Date.now(), total: g.total, max: g.max, pass: g.pass, secs: Object.fromEntries(Object.entries(g.secs).map(([k, s]) => [k, s.score])) }, ...(all[lv] || [])].slice(0, 10);
      save();
    }
    const qs = mock.qs;
    const shown = (q, a) => {
      if (a === undefined || a === null || a === '' || (Array.isArray(a) && !a.length)) return '<i>tidak dijawab</i>';
      if (q.type === 'wo') return `<span class="hz">${esc(a.join(''))}</span>`;
      if (q.type === 'wh') return `<span class="hz">${esc(a)}</span>`;
      const o = q.opts[a];
      return q.type === 'lw' ? `<span class="hz">${esc(o.h)}</span>` : q.type === 'rblank' ? `<span class="hz">${esc(o)}</span>` : esc(o);
    };
    const correct = (q) => (q.type === 'wo' ? `<span class="hz">${esc(q.s.zh)}</span>` : q.type === 'wh' ? `<span class="hz">${esc(q.answer)}</span>` : shown(q, q.answer));
    // What each question was about (each entry is a function: only the question's own fields exist).
    const what = (q) => ({
      lw: () => `Kata: <span class="hz">${esc(q.w.h)}</span> ${esc(q.w.p)} (${esc(q.w.m)})`,
      ltf: () => `${sentHtml(q.s.words)}<div class="m">${esc(q.s.tr)}</div><div class="m">Pernyataan: ${esc(q.statement)}</div>`,
      lsm: () => `${sentHtml(q.s.words)}`,
      lpq: () => `Teks: <span class="hz">${esc(q.title)}</span>. ${esc(q.q)}`,
      rvoc: () => `<span class="hz">${esc(q.w.h)}</span> ${esc(q.w.p)}`,
      rblank: () => `${sentHtml(q.s.words)}<div class="m">${esc(q.s.tr)}</div>`,
      rsm: () => `${sentHtml(q.s.words)}`,
      rpq: () => `Teks: <span class="hz">${esc(q.title)}</span>. ${esc(q.q)}`,
      wo: () => `${sentHtml(q.s.words)}<div class="m">${esc(q.s.tr)}</div>`,
      wh: () => `${sentHtml(q.s.words)}<div class="m">${esc(q.s.tr)}</div>`,
    }[q.type]());
    const review = (onlyWrong) => qs.map((q, j) => {
      const ok = isRight(q, answers[j]);
      if (onlyWrong && ok) return '';
      const n = qs.filter((y, i) => y.sec === q.sec && i <= j).length;
      return `<li class="${ok ? 'ok' : 'bad'}"><div class="rvh"><b>${secName(q.sec)} ${n}</b><span class="tag ${ok ? 'ok' : ''}">${ok ? 'Benar' : 'Salah'}</span></div>
        <div>${what(q)}</div><div class="m">Jawaban Anda: ${shown(q, answers[j])}${ok ? '' : ` · Jawaban benar: ${correct(q)}`}</div></li>`;
    }).join('');
    const mins = `${Math.floor(used / 60)} menit ${used % 60} detik`;
    $('#stage').innerHTML = `${scoreHtml(g.total, `${g.pass ? 'Lulus' : 'Belum lulus'} · dari ${g.max}`, `Batas lulus ${Math.round((g.max * MOCK_PASS) / 100)} (perkiraan). Waktu ${mins}.`, g.pass ? 100 : 40)}
      <div class="secscores">${Object.entries(g.secs).map(([k, s]) => `<div><span>${secName(k)}</span><b>${s.score}</b><small>${s.right} dari ${s.total} benar</small><div class="bar-p"><i style="width:${s.score}%"></i></div></div>`).join('')}</div>
      <div class="sec"><div class="row" style="justify-content:space-between"><h2>Pembahasan</h2><button type="button" class="chip" id="onlywrong" aria-pressed="true">Hanya yang salah</button></div><ul class="review" id="review">${review(true)}</ul></div>
      <div class="row"><button type="button" class="btn primary" id="again">Simulasi baru</button><a class="btn ghost" href="#latihan/${lv}">Selesai</a></div>`;
    $('#onlywrong').addEventListener('click', (e) => {
      const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
      e.currentTarget.setAttribute('aria-pressed', on);
      $('#review').innerHTML = review(on);
    });
    $('#again').addEventListener('click', () => { loadReadings().then(intro); });
    window.scrollTo(0, 0);
  }
}

/* ---------- belajar per bab: the tab Belajar (lib/lesson.js, lib/path-map.js) ---------- */

// web/lessons-1.json … are built by scripts/bab.py: for each chapter of a level its texts, the situation of its story,
// who speaks in it, and the grammar it brings, with a short explanation and questions. The story is in readings.json,
// the words are cards of the HSK sets (ch.k: set → card numbers), and what is finished is kept in S.path.
const PATH_TOP = 6; // the levels that have chapters: HSK 1 to this one
const LESSONS = {}; // level → its chapters, once they were loaded
async function loadLessons(lv) {
  const [all] = await Promise.all([LESSONS[lv] || loadOnce(`lessons-${lv}.json`), loadPictures()]);
  if (all && !LESSONS[lv]) { LESSONS[lv] = goRound(all); if (carryOver(all, pathLog())) saveQuiet(); }
  return all || [];
}
/** The pictures of words and chapters. Without them (no connection) everything works, with the hanzi alone. */
let pictured = false;
const loadPictures = async () => { if (pictured) return; const p = await loadOnce('pictures.json'); if (p) { usePictures(p); pictured = true; } };
/** The lessons that are not a text: name, icon, short name. */
const STEP = { pinyin: ['Pinyin', 'tone'], hanzi: ['Hanzi', 'pen'], kalimat: ['Susun dan ucapkan', 'mic'], tes: ['Tes bab', 'test'] };
/** The stages of the lesson of a text (stagesOf()): the same ones every time, and in the same order. */
const PHASE = { kata: ['Kosakata', 'cards'], dengar: ['Dengar', 'ear'], cerita: ['Baca', 'read'], tata: ['Pola', 'puzzle'], peran: ['Bicara', 'bubble'] };
/** "Dialog 2", "Bacaan 4", or "Bagian 3" of a long story. */
const partName = (ch, k) => `${inParts(ch) ? 'Bagian' : ch.tx[k].d ? 'Dialog' : 'Bacaan'} ${k + 1}`;
/** The name of a lesson of a chapter ("teks-2": the title of that text), and its icon. */
function stepName(ch, name) {
  const [step, k] = stepAt(name);
  if (step !== 'teks') return { long: STEP[step][0], ic: STEP[step][1] };
  return { long: ch.tx[k].ti || partName(ch, k), ic: ch.tx[k].d ? 'bubble' : 'read' };
}
/** The stages of text `k` that are left (stagesLeft()), as this learner's cards and what they read tell. */
const phasesLeft = (ch, k) => stagesLeft(ch, k, pathLog()[ch.id], lessonReady(ch) ? lessonCards(ch) : [], Boolean(readLog()[ch.r]));
/** What to do now in lesson `name`: [the text, "2. Dengar"], or ['', "Pinyin"] where the lesson has no stages. */
function phaseNow(ch, name) {
  const [step, k] = stepAt(name);
  if (step !== 'teks') return ['', STEP[step][0]];
  const all = stagesOf(ch, k); const now = phasesLeft(ch, k)[0] || all[0];
  return [partName(ch, k), `${all.indexOf(now) + 1}. ${PHASE[now][0]}`];
}
/** The same in one line, for a button: "Dialog 1 · Dengar". */
const phaseLabel = (ch, name) => phaseNow(ch, name).filter(Boolean).join(' · ').replace(/\d\. /, '');
/** Has anything of this chapter been finished; and of any chapter at all? */
const touched = (ch) => Object.keys(pathLog()[ch.id] || {}).some((k) => k !== 'at');
/** The flag at the one place to go on. There is no other to choose from: a chapter has one way through it. */
const flag = (fresh) => `<span class="flag">${fresh ? 'Mulai di sini' : 'Lanjut di sini'}</span>`;
const LESSON_FAIL = '<p class="muted">Bab ini belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.</p>';
const pathLog = () => S.path || (S.path = {});
const setFrom = (src) => S.decks.find((d) => d.src === src);
/** The cards of the words a chapter teaches, as far as their sets are in the app; lessonReady: all of them are. */
const lessonCards = (ch) => Object.entries(ch.k).flatMap(([src, ns]) => { const d = setFrom(src); return d ? ns.map((n) => { const id = `${src}:${n}`; return d.cards.find((c) => c.id === id); }).filter(Boolean) : []; });
const lessonReady = (ch) => Object.keys(ch.k).every(setFrom);
const lessonSteps = (ch) => stepsDone(ch, pathLog()[ch.id], lessonReady(ch) ? lessonCards(ch) : [], Boolean(readLog()[ch.r]));
const lessonPassed = (ch) => Boolean(pathLog()[ch.id]?.d);
/** How much of a chapter is finished, 0 to 1. One that was passed is, also when it has got more lessons since. */
const chapterPart = (ch, steps = lessonSteps(ch)) => (lessonPassed(ch) ? 1 : steps.filter(Boolean).length / steps.length);
/** The level of a chapter or of an HSK set ("hsk3-05" → 3), or 0 when this is neither. */
const levelsIn = new Map(); // asked for every word of the dictionary when a lesson opens
function levelIn(id) {
  let lv = levelsIn.get(id);
  if (lv === undefined) { lv = Number(/^hsk(\d)-\d\d$/.exec(id || '')?.[1]); lv = lv >= 1 && lv <= PATH_TOP ? lv : 0; levelsIn.set(id, lv); }
  return lv;
}
const babLv = (raw) => Math.min(PATH_TOP, Math.max(1, Number(raw) || S.set.babLv || 1));

/**
 * The level someone learns chapter by chapter: that of the chapter last worked on, else of the set last used. The
 * next one when all its chapters are finished; 0 when there is none.
 */
function pathLevel() {
  const log = pathLog();
  const last = Object.keys(log).filter(levelIn).sort((a, b) => (log[b].at || 0) - (log[a].at || 0))[0]
    || [...(S.recent || []).map(deckById), ...S.decks].find((d) => levelIn(d?.src))?.src;
  let lv = levelIn(last);
  while (lv && LESSONS[lv] && !currentChapter(LESSONS[lv], log)) lv = lv < PATH_TOP ? lv + 1 : 0;
  return lv;
}
/** The level whose chapter Beranda offers: the one being learned, else where one would begin. 0: the last chapter of the last level is finished. */
const cardLevel = () => pathLevel() || (Object.keys(pathLog()).some(levelIn) ? 0 : babLv());
let cardWas = null; // the chapter this card showed last, and which of its lessons were finished
/**
 * Beranda: the chapter to go on with, its lessons, and a button for the next one. As long as the lessons of the level
 * are not there it only keeps its place (`data-wait`, see fillPathCard).
 */
function pathCard() {
  const lv = cardLevel();
  if (!lv) return `<section class="pathcard" id="pathcard"><div class="kick">Belajar per bab</div><h2>HSK ${PATH_TOP} selesai</h2><a class="btn wide" href="#bab/${PATH_TOP}">Semua bab</a></section>`;
  const all = LESSONS[lv];
  const ch = all && currentChapter(all, pathLog());
  const steps = ch ? lessonSteps(ch) : [];
  const flow = ch ? flowOf(ch) : Array.from({ length: 6 }, () => 'tes');
  const next = ch && nextStep(ch, steps);
  const was = ch && cardWas?.id === ch.id ? cardWas.steps : steps;
  if (ch) cardWas = { id: ch.id, steps };
  const stop = (name, i) => {
    const [, k] = stepAt(name);
    return `<li class="${steps[i] ? `ok${was[i] ? '' : ' new'}` : name === next ? 'now' : ''}"><i>${steps[i] ? icon('check') : k === undefined ? icon(STEP[name][1]) : `<b>${k + 1}</b>`}</i></li>`;
  };
  return `<section class="pathcard" id="pathcard"${ch ? '' : ' data-wait aria-busy="true"'}>
    <div class="kick"><span>HSK ${lv}${ch ? ` · Bab ${ch.n} dari ${all.length}` : ''}</span><a href="#bab/${lv}">Semua bab</a></div>
    <div class="phead">${ch ? disc(ch, chapterPart(ch, steps)) : '<span class="disc"></span>'}<h2>${ch ? esc(ch.t) : 'Belajar per bab'}</h2></div>
    <ol class="steps"${ch ? ` role="img" aria-label="${steps.filter(Boolean).length} dari ${steps.length} pelajaran selesai"` : ''}>${flow.map(stop).join('')}</ol>
    ${ch ? `<a class="btn primary wide" href="#langkah/${ch.id}-${next}">${touched(ch) ? 'Lanjut' : 'Mulai'}: ${esc(phaseLabel(ch, next))}</a>` : `<a class="btn primary wide" href="#bab/${lv}">Buka bab</a>`}</section>`;
}
/** Fills the card once the lessons of its level are there (of the next level too, when every chapter of one is finished). Without them it leads to the map. */
async function fillPathCard() {
  if (!$('#pathcard[data-wait]')) return;
  const late = setTimeout(() => $('#pathcard')?.removeAttribute('aria-busy'), 2500);
  let lv = cardLevel();
  while (lv && !LESSONS[lv] && (await loadLessons(lv)).length) lv = cardLevel();
  clearTimeout(late);
  await intro?.over; // the card is still turning over
  const card = $('#pathcard[data-wait]');
  if (!card) return;
  if (lv && !LESSONS[lv]) card.removeAttribute('aria-busy'); else card.outerHTML = pathCard();
}

/** #bab/2 is the map of HSK 2, #bab/hsk2-23 that map with the sheet of one chapter open. */
function babView(_, raw = '') {
  const here = location.hash;
  const one = levelIn(raw);
  const lv = one || babLv(raw);
  if (S.set.babLv !== lv) { S.set.babLv = lv; saveQuiet(); }
  const draw = (all) => {
    const ch = one && all.find((c) => c.id === raw);
    if (one && !ch) { location.replace(`#bab/${lv}`); return; } // a chapter of an earlier version, bookmarked
    mapView(all, lv, ch);
    if (ch) { chapterSheet(ch, true); fromMap = false; }
  };
  if (LESSONS[lv]) { draw(LESSONS[lv]); return undefined; }
  const [first, n] = CHAPTERS[lv]; const all = Array.from({ length: n }, (_, i) => ({ id: `hsk${lv}-${String(first + i).padStart(2, '0')}` }));
  app.innerHTML = `<div class="map">${sceneryAt(lv, n, mapStart(wayFor(lv, n), all.indexOf(all.find((c) => c.id === raw) || all.find((c) => c.id === learnt) || currentChapter(all, pathLog())), one))}${mapTop(lv)}<p class="muted wait">Memuat bab…</p></div>`;
  $('#levels').addEventListener('click', () => levelSheet(lv));
  return loadLessons(lv).then((all) => {
    if (location.hash !== here) return;
    if (all.length) draw(all); else $('.map > .muted').outerHTML = LESSON_FAIL;
  });
}
const wideMap = () => innerWidth > innerHeight * 0.75;
const mapWidth = () => Math.min(innerWidth, 480);
/** Where the `n` chapters of level `lv` stand on it: { points, height }. In the pixel look they are houses along another way (lib/pixel-map.js). */
const wayFor = (lv, n) => (pixelOn() ? pixelWay(n, mapWidth(), lv) : wayOf(n, mapWidth()));
/** Where the map stands when it opens: where it was left, or at chapter `i` (0 …; above its sheet with `open`). */
const mapStart = ({ points }, i, open) => (scrollAt.has(entry) ? scrollAt.get(entry) : Math.max(0, points[Math.max(0, i)][1] - (pixelOn() ? 56 : 0) - innerHeight * (open ? 0.2 : 0.42)));
const seasonNow = (n, top) => seasonAt(top + innerHeight / 2, n);
/** The season (0 …) that shows most there, and the scenery of level `lv` with `n` chapters for a map scrolled to `top`. */
const seasonOf = ([k, part]) => (part > 0.5 ? k + 1 : k);
const sceneryAt = (lv, n, top) => (pixelOn() ? '' : scenery(lv, wideMap(), seasonOf(seasonNow(n, top))));
/** The season changes along the way: the scenery of the next one comes over the one before (each is a layer of its own). */
function turnSeason() {
  const map = $('.map[data-lv]'); if (!map) return;
  if (pixelOn()) { seeLand(window.scrollY - 240, window.scrollY + innerHeight + 240); return; } // the seasons lie one after the other there
  const lv = Number(map.dataset.lv); const [k, part] = seasonNow(LESSONS[lv].length, window.scrollY);
  SEASONS.forEach((name, i) => {
    const seen = i === k ? part < 1 : i === k + 1 && part > 0;
    const layer = map.querySelector(`[data-season="${i}"]`) || (seen && addSeason(map, lv, i));
    if (!layer) return;
    // Written only when it is another one: this runs with every frame of scrolling.
    const o = String(i === k + 1 ? part : 1); if (layer.hidden === seen) layer.hidden = !seen; if (seen && (layer.style.opacity || '1') !== o) layer.style.opacity = o;
  });
  const under = map.querySelector('.goon'); const name = SEASONS[seasonOf([k, part])];
  if (under && !under.classList.contains(name)) under.className = `goon ${name}`;
}
function addSeason(map, lv, i) {
  const after = [...map.querySelectorAll('.season')].filter((e) => Number(e.dataset.season) < i).pop();
  if (after) after.insertAdjacentHTML('afterend', scenery(lv, wideMap(), i)); else map.insertAdjacentHTML('afterbegin', scenery(lv, wideMap(), i));
  return map.querySelector(`[data-season="${i}"]`);
}
addEventListener('scroll', () => { if (routeName === 'bab') turnSeason(); }, { passive: true });
const mapTop = (lv) => `<h1 class="vh">Belajar HSK ${lv}</h1><div class="mtop"><button type="button" class="pill" id="levels" aria-haspopup="dialog" aria-label="HSK ${lv}, pilih tingkat">HSK ${lv} ${icon('down')}</button>
    ${streakNow() ? `<a class="pill fire" href="#stats" aria-label="${streakNow()} hari beruntun">${icon('flame')} ${streakNow()}</a>` : ''}</div>`;

let seeLand = () => {}; // pixel look: draws what lies between two heights of the map
let mapWas = {}; // how much of each chapter was finished when the map was last on the screen
let learnt = ''; // the chapter of the lesson that was left last: the map shows it
/** The map: the chapters of a level along a way, over the scenery of that level, and the lesson to go on with. */
function mapView(all, lv, open) {
  const now = currentChapter(all, pathLog());
  const pixel = pixelOn(); const way = wayFor(lv, all.length); const { points, height } = way;
  const parts = all.map((ch) => chapterPart(ch));
  const gone = now ? all.indexOf(now) + 1 : all.length;
  const stop = (ch, i) => {
    const [x, y] = points[i]; const steps = lessonSteps(ch); const passed = lessonPassed(ch);
    return `<li style="left:${x}px;top:${y}px"><a class="stop${passed ? ' passed' : ''}${ch === now ? ' now' : ''}"${pixel ? ` style="--h:${houseHigh(lv, i)}px"` : ''} href="#bab/${ch.id}" data-ch="${ch.id}"${ch === now ? ' aria-current="step"' : ''} aria-haspopup="dialog">
      ${ch === now ? flag(!Object.keys(pathLog()).some((id) => levelIn(id) && touched({ id }))) : ''}${pixel ? '' : disc(ch, parts[i])}<span class="plate"><small>Bab ${ch.n}</small><span class="vh">: </span>${esc(ch.t)}<span class="vh">, ${passed ? 'selesai' : `${steps.filter(Boolean).length} dari ${steps.length} pelajaran selesai`}</span>${pixel && parts[i] && !passed ? `<i class="pbar"><b style="width:${Math.round(parts[i] * 100)}%"></b></i>` : ''}</span>${passed ? `<span class="seal2" aria-hidden="true">${icon('check')}</span>` : ''}</a></li>`;
  };
  const at = points[now ? all.indexOf(now) : 0];
  const next = now && nextStep(now, lessonSteps(now));
  // A first look at the map shows the chapter to go on with, or the one just learned; coming back restores where it was scrolled.
  const look = open || all.find((c) => c.id === learnt) || now;
  const top = mapStart(way, all.indexOf(look), open);
  const lines = pixel ? `<path class="gone" d="${way.line(gone)}"/>` : `<path class="edge" d="${lineOf(points)}"/><path d="${lineOf(points)}"/><path class="gone" d="${lineOf(points, gone)}"/>`;
  app.innerHTML = `<div class="map" data-lv="${lv}">${pixel ? '<div class="land" aria-hidden="true"></div>' : sceneryAt(lv, all.length, top)}${mapTop(lv)}
    <div class="way" style="width:${mapWidth()}px;height:${height}px"><svg width="${mapWidth()}" height="${height}" aria-hidden="true">${lines}</svg>
      <ol>${all.map(stop).join('')}</ol>${now && mascotOn() ? `<div class="mate${at[0] > mapWidth() * 0.55 ? ' left' : ''}" style="left:${at[0]}px;top:${at[1]}px" aria-hidden="true">${hong('sapa')}</div>` : ''}</div>
    ${now ? `<div class="goon ${SEASONS[seasonOf(seasonNow(all.length, top))]}"><a href="#langkah/${now.id}-${next}">${disc(now, chapterPart(now))}<span class="what"><small>${['Bab ' + now.n, phaseNow(now, next)[0]].filter(Boolean).join(' · ')}</small><b>${esc(phaseNow(now, next)[1])}</b></span><span class="begin">${icon('play')}</span></a></div>` : ''}</div>`;
  if (pixel) { landWide = innerWidth; seeLand = layLand($('.land'), { lv, n: all.length, wide: innerWidth, night: darkNow() }); }
  $('#levels').addEventListener('click', () => levelSheet(lv));
  // A lesson finished since the map was last seen: its ring closes further, and a chapter that is passed gets its seal.
  all.forEach((ch, i) => {
    const was = mapWas[ch.id];
    if (was !== undefined && was < parts[i]) {
      const li = $(`[data-ch="${ch.id}"]`);
      const ring = li.querySelector('.fill'); const bar = li.querySelector('.pbar b');
      if (ring) move(ring, [{ strokeDasharray: ringOf(was) }, { strokeDasharray: ringOf(parts[i]) }], 700, { delay: 250, fill: 'backwards' });
      if (bar) move(bar, [{ transform: `scaleX(${was / parts[i]})` }, { transform: 'none' }], 700, { delay: 250, fill: 'backwards', easing: 'steps(8)' });
      if (lessonPassed(ch)) unfold(li.querySelector('.seal2'), 800);
    }
    mapWas[ch.id] = parts[i];
  });
  learnt = '';
  warmSoon(now);
  if (look && !scrollAt.has(entry)) window.scrollTo(0, top);
  turnSeason();
  if (pixel) return;
  // The other seasons are drawn while nothing moves, so that they are there when the way comes to them.
  const map = $('.map'); const ahead = () => { const i = map.isConnected ? SEASONS.findIndex((_, k) => !map.querySelector(`[data-season="${k}"]`)) : -1; if (i < 0) return; if (!document.documentElement.dataset.way) addSeason(map, lv, i).hidden = true; later(ahead); };
  const later = (f) => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 2000 }) : f()), 300);
  later(ahead);
}
addEventListener('resize', () => {
  const lv = Number($('.map')?.dataset.lv);
  if (lv && routeName === 'bab' && LESSONS[lv] && ($('.way').style.width !== `${mapWidth()}px` || (pixelOn() && landWide !== innerWidth))) redraw();
});
let landWide = 0; // the width of the window the land of the pixel look was laid for

/**
 * On the map the address only says whose sheet is open: going from one to the other leaves the map as it is. True when
 * that was all there is to do.
 */
function sameMap() {
  const [name, id = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const lv = Number($('.map')?.dataset.lv);
  if (name !== 'bab' || routeName !== 'bab' || !lv || (levelIn(id) || babLv(id)) !== lv) return false;
  const ch = levelIn(id) && LESSONS[lv].find((c) => c.id === id);
  if (levelIn(id) && !ch) return false;
  scrollAt.set(entry, window.scrollY);
  if (!Number.isFinite(history.state?.k)) history.replaceState({ ...(history.state || {}), k: nextEntry++ }, '');
  const back = history.state.k < entry;
  entry = history.state.k; shown = location.hash;
  if (ch) { chapterSheet(ch); fromMap = !back; } else sinkSheet();
  return true;
}
let fromMap = false; // the sheet was opened by a tap on the map, which lies one step back in the history
/** Closes the sheet; that of a chapter has an address, and goes back to that of the map. */
function leaveSheet() {
  const d = $('#sheet');
  if (!d || d.dataset.left) return; // a second tap on its ✕ went one more step back, out of the map
  d.dataset.left = '1';
  if (!d.dataset.ch) sinkSheet(); else if (fromMap) history.back(); else location.replace(`#bab/${levelIn(d.dataset.ch)}`);
}
function sinkSheet() {
  const d = $('#sheet');
  if (!d?.open || d.classList.contains('down')) return;
  d.classList.add('down');
  setTimeout(() => { d.close(); d.remove(); }, calm() || d.dataset.away ? 0 : 200); // away: pulled down, out of sight already
}
/** A sheet that comes up over the map. `still`: it is there at once, with the screen. */
function openSheet(html, { ch = '', still = false } = {}) {
  document.querySelectorAll('#sheet').forEach((d) => { if (d.open) d.close(); d.remove(); });
  $('.map').insertAdjacentHTML('beforeend', `<dialog class="sheet${still ? ' still' : ''}" id="sheet" data-ch="${ch}" aria-labelledby="sheet-t" tabindex="-1"><span class="grip" aria-hidden="true"></span>${html}</dialog>`);
  const d = $('#sheet');
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
  d.focus({ preventScroll: true });
  d.addEventListener('cancel', (e) => { e.preventDefault(); leaveSheet(); });
  // Outside it (its backdrop belongs to it), or on its ✕.
  const beside = (e) => { const r = d.getBoundingClientRect(); return e.clientY < r.top || e.clientX < r.left || e.clientX > r.right; };
  d.addEventListener('click', (e) => { if (e.target.closest('button.shut') || (e.target === d && beside(e))) leaveSheet(); });
  pull(d, leaveSheet);
}
const shutBtn = () => `<button type="button" class="icon shut" aria-label="Tutup">${icon('x')}</button>`;
function levelSheet(cur) {
  openSheet(`<div class="shead"><div><h2 id="sheet-t">Pilih tingkat</h2></div>${shutBtn()}</div><ul class="lsteps">${Object.entries(CHAPTERS).map(([lv, [, n]]) => {
    const done = passedIn(lv, pathLog());
    return `<li><a class="lstep${Number(lv) === cur ? ' now' : ''}" href="#bab/${lv}"${Number(lv) === cur ? ' aria-current="page"' : ''}><span class="face0 sign" aria-hidden="true">${lv}</span><span class="tl"><b>HSK ${lv}</b><small>${done ? `${done} dari ${n} bab selesai` : `${n} bab · ${LEVEL_WORDS[lv - 1]} kata`}</small></span>${Number(lv) === cur ? icon('check') : ''}</a></li>`;
  }).join('')}</ul>`);
  // The level that is open already: its address does not change.
  $('#sheet [aria-current]').addEventListener('click', (e) => { e.preventDefault(); leaveSheet(); });
}

const andList = (a) => (a.length < 3 ? a.join(' dan ') : `${a.slice(0, -1).join(', ')}, dan ${a[a.length - 1]}`);

/** Where to go after a finished chapter: [label, address] of the next one, after the last of one that was left out, then of the next level. */
function afterChapter(ch, all) {
  const after = all[all.indexOf(ch) + 1] || all.find((c) => c !== ch && !lessonPassed(c));
  return after ? [`Bab berikutnya: ${after.t}`, `#bab/${after.id}`] : ch.lv < PATH_TOP ? [`Lanjut ke HSK ${ch.lv + 1}`, `#bab/${ch.lv + 1}`] : ['Ke peta', `#bab/${ch.lv}`];
}

const starRow = (n) => `<span class="stars3" role="img" aria-label="${n} dari 3 bintang">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">${icon('star')}</i>`).join('')}</span>`;
/** The sheet of a chapter: what it is about, its lessons, and other ways to practise its words. */
function chapterSheet(ch, still = false) {
  readyVoices(ch.r);
  const p = pathLog()[ch.id] || {};
  const steps = lessonSteps(ch); const now = nextStep(ch, steps);
  const about = {
    pinyin: () => ch.py, hanzi: () => ch.hz, kalimat: () => 'Lima disusun, tiga diucapkan', tes: () => (p.t ? `Nilai terbaik ${p.t}%` : `Selesai dengan nilai ${LESSON_PASS}%`),
    teks: (k) => [inParts(ch) ? '' : partName(ch, k), ch.tx[k].w ? `${ch.tx[k].w} kata` : '', patternsOf(ch, k).length ? `pola ${andList(patternsOf(ch, k).map((g) => g.w))}` : ''].filter(Boolean).join(' · ') || 'Bagian cerita',
  };
  /** The stages of the text to go on with, in a row: what comes first, and what after it. */
  const strip = (k) => {
    const left = phasesLeft(ch, k);
    return `<span class="strip">${stagesOf(ch, k).map((s, i) => `<span class="${s === left[0] ? 'now' : left.includes(s) ? '' : 'ok'}"><i>${icon(left.includes(s) ? PHASE[s][1] : 'check')}<b>${i + 1}</b></i>${PHASE[s][0]}</span>`).join('')}</span>`;
  };
  const row = (name, i) => {
    const [step, k] = stepAt(name); const { long, ic } = stepName(ch, name);
    const who = step === 'teks' ? ch.tx[k].by || [] : [];
    const faces = who.length ? who.slice(0, 2).map(([hz1, voice]) => `<span class="face0">${person(hz1, { voice, portrait: true })}</span>`).join('') : `<span class="face0 sign">${icon(ic)}</span>`;
    const stars = starsOf(name, p);
    return `<li>${name === now ? flag(!touched(ch)) : ''}<a class="lstep${name === now ? ' now' : ''}" href="#langkah/${ch.id}-${name}"${name === now ? ' aria-current="step"' : ''}><span class="faces" aria-hidden="true">${faces}</span>
      <span class="tl"><b>${esc(long)}</b><small>${mixHz(about[step](k))}</small></span>${stars ? starRow(stars) : steps[i] ? `${icon('check')}<span class="vh">Selesai</span>` : ''}${name === now && step === 'teks' ? strip(k) : ''}</a></li>`;
  };
  const chip = ([mode, ic, label]) => `<a class="chip" href="#${mode}/bab-${ch.id}">${icon(ic)} ${label}</a>`;
  const go = now ? `<div class="sgo"><a class="btn primary wide" href="#langkah/${ch.id}-${now}">${touched(ch) ? 'Lanjut' : 'Mulai'}: ${esc(phaseLabel(ch, now))}</a></div>` : '';
  openSheet(`${pixelOn() ? `<div class="sroom">${room(ch.tx[0].pl)}</div>` : ''}<div class="shead">${disc(ch, chapterPart(ch, steps))}<div><small>HSK ${ch.lv} · Bab ${ch.n}</small><h2 id="sheet-t">${esc(ch.t)}</h2><p><span class="hz" lang="zh-CN">${esc(zh(ch.rt))}</span> · ${ch.w} kata</p></div>${shutBtn()}</div>
    <p class="can">Setelah bab ini, Anda bisa ${esc(ch.can)}.</p>
    <ol class="lsteps">${flowOf(ch).map(row).join('')}</ol>
    ${lessonReady(ch) && lessonCards(ch).length ? `<h3>Latihan lain</h3><div class="tools more">${[['flash', 'cards', 'Kartu'], ['listen', 'ear', 'Dengar'], ['tones', 'tone', 'Nada'], ['write', 'pen', 'Tulis'], ['match', 'match', 'Cocokkan'], ['review', 'review', 'Ulasan']].map(chip).join('')}</div>` : ''}${go}`, { ch: ch.id, still });
  warmSoon(ch);
}

/** The sets of the level of a chapter that are not in the app yet, and reading ahead those that its first lesson will add. */
const setsLacking = async (ch) => (S.library.length ? S.library : (await getJSON('index.json', { remote: false })).decks).filter((e) => levelIn(e.id) === ch.lv && !setFrom(e.id));
async function warmSets(ch) {
  if (navigator.connection?.saveData || lessonReady(ch)) return;
  const some = S.decks.some((d) => levelIn(d.src) === ch.lv);
  (await setsLacking(ch)).filter((e) => !some || ch.k[e.id]).forEach(warmSet);
}
/** The same once the screen that leads to the lesson stands. */
const warmSoon = (ch) => { if (ch && !lessonReady(ch)) setTimeout(() => warmSets(ch).catch(() => {}), 400); };

/** After a lesson has added the sets it needs (`n` words): the others of `sets`, one by one so that nothing stutters, in the order of the library. */
async function restOfLevel(ch, sets, n) {
  for (const e of sets) {
    if (setFrom(e.id)) continue;
    n += await addSet(e).catch(() => 0);
    await new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 100 }) : setTimeout(ok, 0)));
  }
  if (!n) return;
  const at = new Map(sets.map((e, i) => [e.id, i]));
  const mine = S.decks.filter((d) => at.has(d.src)).sort((a, b) => at.get(a.src) - at.get(b.src));
  S.decks = [...S.decks.filter((d) => !at.has(d.src)), ...mine];
  save(); wordsAdded();
  toast(sets.length ? `HSK ${ch.lv} masuk ke Set saya: ${n} kata.` : `${n} kata masuk ke Set saya.`);
}

/**
 * What a lesson works with: the chapter, its story in lines and in sentences, the cards of its words and their
 * examples. For a text and the test, whose words are learned, the sets of these words are added when they are not in
 * the app yet; with none of its level there all of them, as in the beginning.
 */
async function openLesson(id, name) {
  const [step] = stepAt(name);
  const [all, reads] = await Promise.all([loadLessons(levelIn(id)), loadReadings()]);
  const ch = all.find((c) => c.id === id);
  const story = ch && reads.find((p) => p.id === ch.r);
  if (!story) return null;
  const heard = (c) => [...packsOf(c.r), ...c.g.map((g) => g.p)];
  readyPacks(heard(ch)).then(() => { const next = all[all.indexOf(ch) + 1]; if (next && !navigator.connection?.saveData) readyPacks(heard(next)); }); // the one after it, too: there may be no internet then
  if (!flowOf(ch).includes(name)) return { ch }; // not every chapter has a Pinyin or Hanzi lesson
  let cards = lessonCards(ch);
  if (step !== 'pinyin' && step !== 'hanzi') await dictReady;
  if (step !== 'pinyin' && step !== 'hanzi' && !lessonReady(ch)) {
    const sets = await setsLacking(ch);
    const need = sets.filter((e) => ch.k[e.id]);
    if (step === 'kalimat') { // sentences with its words are made without the sets too
      const files = await Promise.all(need.map(fetchSet));
      cards = [...cards, ...files.flatMap((f) => f.cards.filter((c) => ch.k[f.id].includes(Number(c.id))))];
    } else {
      const some = S.decks.some((d) => levelIn(d.src) === ch.lv);
      const n = (await Promise.all(need.map(addSet))).reduce((a, b) => a + b, 0);
      cards = lessonCards(ch);
      setTimeout(() => restOfLevel(ch, some ? [] : sets, n).catch(() => {}), calm() ? 0 : 450); // when the lesson stands
    }
  }
  if (step === 'teks') await Promise.all([loadSwaps(), inParts(ch) && loadRoles()]);
  if (step === 'pinyin' || step === 'hanzi') return openWriting(ch, all, story, step);
  await dictReady; // without dict.json the words of the sets just added are needed
  if (tradOn()) await loadTrad();
  gramGlossary([story, (inParts(ch) && ROLES?.[ch.id]) || {}]);
  const lines = linesOf(story);
  // Examples of the cards are for whoever knows the whole level: only those without a word of a later chapter are used.
  const met = new Set([...WORDS.filter((w) => levelIn(w.deck) && levelIn(w.deck) < ch.lv).map((w) => w.h), ...all.slice(0, ch.n).flatMap((c) => c.h.split(' ')), ...Object.keys(story.gl)]);
  const examples = familiar(examplesOf(cards), met);
  // A chapter of which the learner has deleted most cards takes wrong options from the rest of the level.
  const pool = cards.length >= 8 ? cards : [...cards, ...WORDS.filter((w) => levelIn(w.deck) === ch.lv)];
  // Words with a picture, to choose from: those of the chapter and of the ones before it.
  const album = [...cards, ...WORDS.filter((w) => levelIn(w.deck) && levelIn(w.deck) <= ch.lv && met.has(w.h) && !cards.some((c) => c.h === w.h))].filter((c) => pictureOf(c.h));
  return { ch, all, story, lines, pieces: piecesOf(lines, ch.lv), examples, cards, pool, album };
}

let WRITING;
const loadWriting = async () => { WRITING ||= await loadOnce('writing.json'); };
/** The Pinyin or Hanzi lesson of a chapter: its screens, and the strokes of the hanzi in them. */
async function openWriting(ch, all, story, step) {
  await loadWriting();
  const { q, c = '' } = WRITING[ch.id][step === 'pinyin' ? 'py' : 'hz'];
  const [strokes] = await Promise.all([Promise.all([...c].map(strokeData)), dictReady, tradOn() ? loadTrad() : null, c ? loadWriter().catch(() => null) : null]);
  gramGlossary([story]);
  return { ch, all, story, screens: q, glyphs: Object.fromEntries([...c].map((x, i) => [x, strokes[i]])) };
}

/** #langkah/hsk4-31-teks-2: one lesson of a chapter, played screen by screen; hsk4-31-kalimat, -tes, -pinyin and -hanzi are the others. */
function langkahView(_, raw = '') {
  const here = location.hash;
  const [, id, name = ''] = /^(hsk\d-\d\d)-([a-z]+(?:-\d)?)$/.exec(raw) || [];
  const [step, k] = stepAt(name);
  // Until 2.0.14 the words, the story and the grammar were steps of their own.
  if (levelIn(id) && /^(kata|cerita|tata)$/.test(step)) { location.replace(k === undefined ? `#bab/${id}` : `#langkah/${id}-teks-${k + 1}`); return undefined; }
  if (!RUN[step] || !levelIn(id)) { location.replace(`#bab/${babLv()}`); return undefined; }
  learnt = id;
  app.innerHTML = `<header class="top lesson"><div class="bar"><a class="icon" href="#bab/${levelIn(id)}" aria-label="Tutup">${icon('x')}</a><h1 class="vh">${STEP[step]?.[0] || 'Pelajaran'}</h1><div class="lsegs" id="lsegs" role="progressbar" aria-label="Kemajuan pelajaran" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div></div></header>
    <div class="page study"><div id="stage"><p class="muted wait">Memuat…</p></div></div>`;
  return openLesson(id, name).catch(() => null).then((x) => {
    if (location.hash !== here || !$('#stage')) return undefined;
    const all = LESSONS[levelIn(id)];
    if (!x && all && !all.some((c) => c.id === id)) { location.replace(`#bab/${levelIn(id)}`); return undefined; } // a chapter of an earlier version, kept open or bookmarked
    if (!x) { $('#stage').innerHTML = LESSON_FAIL; return undefined; }
    if (!flowOf(x.ch).includes(name)) { location.replace(`#bab/${id}`); return undefined; }
    Object.assign(x, { name, k });
    $('header.top h1').textContent = `Bab ${x.ch.n}: ${stepName(x.ch, name).long}`;
    $('#stage').classList.toggle('nopy', S.set.readPy === false);
    $('#stage').classList.toggle('notr', S.set.babTr === false);
    underHead($('#stage'));
    return RUN[step](x);
  });
}

/** The progress of a lesson at the top of the screen: its `stages`, each [name, icon], those before stage `at` full, that one with its name and as far as `part` (0–1). */
function lessonBar(stages, at, part) {
  const bar = $('#lsegs'); const n = stages.length;
  if (!bar) return;
  if (bar.children.length !== n) bar.innerHTML = stages.map(([name, ic], i) => `<i><span>${icon(ic)}<em>${n > 1 ? `${i + 1}. ` : ''}${name}</em></span><u><b></b></u></i>`).join('');
  [...bar.children].forEach((el, i) => { const is = i < at ? 'ok' : i === at ? 'now' : ''; if (el.className !== is) el.className = is; });
  $$('#lsegs b').forEach((b, i) => { b.style.transform = `scaleX(${i < at ? 1 : i === at ? part.toFixed(3) : 0})`; });
  bar.setAttribute('aria-valuenow', Math.round(((at + part) / n) * 100));
}

/** The screens that fill the window: the scenes. */
const WHOLE = ['telinga', 'adegan', 'peran'];
/**
 * Plays the screens `qs` of a stage. SCREEN[q.t](q, x) draws one; it calls x.mark(ok) when it was answered (x.tell for
 * each of several answers) and x.next() to go on. A wrong answer comes back a few screens later when `again(q)` holds.
 * `done(results)` draws what follows; a result is { q, ok }, and q.tries counts how often that question came back.
 * `bar`: [stages, this one, where in it these screens begin, where they end].
 */
function playStep(lesson, qs, { again = () => false, done, bar = [[STEP[lesson.name]], 0, 0, 1] }) {
  const total = qs.reduce((n, q) => n + (q.n || 1), 0);
  const queue = [...qs]; const results = [];
  let passed = 0; let cur = null; let begun = lessonPassed(lesson.ch);
  const head = (extra = 0) => { lessonBar(bar[0], bar[1], bar[2] + (bar[3] - bar[2]) * Math.min(1, (passed + extra) / total)); return ''; };
  /** The chapter to go on with from here on, though nothing of it is finished. */
  const begin = () => { if (!begun) { begun = true; noteStep(pathLog(), lesson.ch.id, {}); save(); } };
  const next = () => {
    if (cur) {
      const { q, ok } = cur;
      results.push(cur);
      if (ok === false && again(q)) {
        const last = queue.findIndex((o) => o.t === 'ucap' || o.t === 'jodoh'); // saying the sentences stays last, and matching the words
        queue.splice(Math.min(4, last < 0 ? queue.length : last), 0, { ...q, tries: (q.tries || 0) + 1 });
      } else passed += q.n || 1;
    }
    stopSpeech();
    dropRec();
    window.scrollTo(0, 0);
    requestAnimationFrame(() => window.scrollTo(0, 0)); // again: a page that was still gliding to a new line keeps a few pixels of it
    if (!queue.length) { cur = null; guard = null; head(); done(results); return; }
    cur = { q: queue.shift() };
    const stage = $('#stage');
    stage.dataset.key = `${++screenNo}`;
    stage.classList.toggle('whole', WHOLE.includes(cur.q.t));
    head();
    SCREEN[cur.q.t](cur.q, x);
  };
  const x = {
    ...lesson, next, head,
    mark: (ok) => { cur.ok = ok; begin(); },
    tell: (ok, t) => { results.push({ q: { t }, ok }); begin(); },
    drop: (test) => { for (let k = queue.length - 1; k >= 0; k--) if (test(queue[k])) { queue.splice(k, 1); passed++; } },
  };
  const keys = (e) => {
    if (e.target.closest?.('input, textarea')) return;
    if (/^[1-4]$/.test(e.key)) $$('#stage .opt')[Number(e.key) - 1]?.click();
    if (e.key === ' ' && $('#play') && !e.target.closest?.('button, a, summary, [role=button]')) { e.preventDefault(); $('#play').click(); }
  };
  cleanup?.(); // the part played before this one
  document.addEventListener('keydown', keys);
  cleanup = () => { stopSpeech(); hearStop?.(); document.removeEventListener('keydown', keys); };
  guard = { msg: 'Keluar dari pelajaran ini? Bagian yang sudah selesai tersimpan, sisanya bisa dilanjutkan nanti.', dirty: () => [...results, cur].some((r) => r && r.ok !== undefined) };
  next();
}
let screenNo = 0; // tells one screen of a lesson from the next (lib/stage.js)

/** [right, asked] of a stage, at the first try, before a question came back. */
const firstTry = (results) => { const asked = results.filter((r) => r.ok !== undefined && !r.q.tries); return [asked.filter((r) => r.ok).length, asked.length]; };
/** After lesson `name`: [label, address] of the next one that is not finished yet, or of the next chapter. */
function onward(ch, name, all) {
  const flow = flowOf(ch); const done = lessonSteps(ch);
  const open = flow.filter((_, k) => !done[k]);
  // After the sounds comes whatever is first: they can be learned before the first text too.
  const next = (name !== 'pinyin' && open.find((s) => flow.indexOf(s) > flow.indexOf(name))) || open[0];
  return next && !lessonPassed(ch) ? [`Lanjut: ${phaseLabel(ch, next)}`, `#langkah/${ch.id}-${next}`] : afterChapter(ch, all);
}
/** The last screen of a lesson: Hong Hong, the stars, the words it brought, and the way on: { stars, title, text, words, seal, go: [label, address or function], below }. */
function finish(x, { stars = 0, title, text, words = [], seal = false, go = onward(x.ch, x.name, x.all), below = '' }) {
  const stage = $('#stage'); const map = `#bab/${x.ch.lv}`;
  stage.dataset.key = `${++screenNo}`; stage.classList.remove('whole');
  const [label, to] = go;
  stage.innerHTML = `<div class="finish" data-cheer="${stars > 1 ? 1 : ''}">${hongOr(stars ? 'selesai' : 'pikir', 'clap', `<span class="fin">${icon(stars ? 'check' : 'review')}</span>`)}
    ${stars ? `<div class="stars" role="img" aria-label="${stars} dari 3 bintang">${[1, 2, 3].map((i) => `<i class="${i <= stars ? 'on' : ''}">${icon('star')}</i>`).join('')}</div>` : ''}
    <h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>${seal ? '<span class="seal hz" lang="zh-CN" aria-hidden="true">合格</span>' : ''}
    ${words.length ? `<div class="got">${words.slice(0, 12).map((c) => `<span>${picture(pictureOf(c.h))}<span class="hz" lang="zh-CN">${hz(c)}</span></span>`).join('')}${words.length > 12 ? `<span>+${words.length - 12}</span>` : ''}</div>` : ''}</div>${weekHtml()}
    <div class="pend">${typeof to === 'string' ? `<a class="btn primary wide" id="go" href="${to}">${esc(label)}</a>` : `<button type="button" class="btn primary wide" id="go">${esc(label)}</button>`}
    ${to === map ? '' : `<a class="btn ghost wide" id="map" href="${map}">Ke peta</a>`}</div>${below}`;
  $$('.finish .stars .on').forEach((el, i) => move(el, [{ transform: 'scale(0) rotate(-50deg)' }, { transform: 'none' }], 340, { delay: 160 + i * 150, easing: SPRING, fill: 'backwards' }));
  $$('.finish .got > span').forEach((el, i) => move(el, [{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, { delay: 520 + i * 40, fill: 'backwards' }));
  // What comes next takes the place of this lesson, so the browser's back button does not start this one again.
  $$('#go, #map').forEach((b) => b.addEventListener('click', (e) => { if (typeof to === 'function' && b.id === 'go') to(); else { e.preventDefault(); location.replace(b.getAttribute('href')); } }));
  $('#go').focus({ preventScroll: true });
}

/**
 * The stages of a text. Each saves what was finished and calls done(results). `bar` as in playStep, without the last two.
 */
const STAGE = {
  /** The whole text by ear, with a question to listen for where it has two or more, and what one of its sentences means. */
  dengar(x, bar, done) {
    const { ch, story, k } = x; const { ti = ch.t, t = ch.rt, s = k ? '' : ch.sit } = story.tx?.[k] || {};
    const { lines, qs } = storyPart(ch, story, x.lines, k);
    const heard = shuffle(hearable(piecesOf(lines, ch.lv)))[0];
    playStep({ ...x, lines }, [{ t: 'telinga', n: lines.length, part: lines, q: byEar(qs), about: { ti, t, s }, spec: ch.tx[k].pl, by: ch.tx[k].by || [], kick: `Bab ${ch.n} · ${partName(ch, k)}` }, ...(heard ? [hearing(heard, x.pieces)] : [])], { bar: [...bar, 0, 1], done: (results) => {
      noteStep(pathLog(), ch.id, { [noted('l', k)]: results.some((r) => r.q.t === 'telinga' && r.ok) ? 2 : 1 });
      save(); done(results);
    } });
  },
  /** The same text to read: a scene, or line by line; each question that is left right after the line that answers it. */
  cerita(x, bar, done) {
    const { ch, story, k } = x; const about = story.tx?.[k] || {}; const spec = ch.tx[k].pl;
    const { lines, qs: all } = storyPart(ch, story, x.lines, k); const qs = all.filter((q) => q !== byEar(all));
    const list = [];
    if (ch.tx[k].d) list.push({ t: 'adegan', n: lines.length, part: lines, qs, spec });
    else {
      let from = 0;
      lines.forEach((l, i) => {
        const here = qs.filter((q) => q.at === l);
        if (!here.length && i < lines.length - 1) return;
        list.push({ t: 'baca', n: i + 1 - from, from, to: i + 1, about: { ...about, kick: `Bab ${ch.n} · ${partName(ch, k)}`, ti: about.ti || ch.rt, s: about.s || (k ? '' : ch.sit) }, spec }, ...here.map((q) => ({ t: 'paham', ...q, upto: i + 1 })));
        from = i + 1;
      });
    }
    playStep({ ...x, lines }, list, { bar: [...bar, 0, 1], done: (results) => {
      const right = results.filter((r) => r.q.t === 'paham' && r.ok).length + (pathLog()[ch.id]?.[noted('l', k)] > 1 ? 1 : 0); // the one answered by ear too
      const p = noteStep(pathLog(), ch.id, { [noted('c', k)]: 1, [noted('r', k)]: right, ...(inParts(ch) && (pathLog()[ch.id]?.c || 0) === k ? { c: k + 1 } : {}) });
      // All of them read: the story counts as read in Bacaan too.
      if (ch.tx.every((_, i) => p[noted('c', i)] || (p.c || 0) > i)) readLog()[story.id] = { at: Date.now(), score: Math.min(story.q.length, ch.tx.reduce((sum, _, i) => sum + (p[noted('r', i)] || 0), 0)), n: story.q.length };
      save(); done(results);
    } });
  },
  /** Its words, about eight at a time: from then on they come back in Ulasan. */
  kata(x, bar, done) {
    const { ch, k } = x; const key = noted('v', k);
    const parts = partsOf(storyOrder(textCards(ch, k, x.cards), x.story));
    const said = [];
    const save1 = (n) => {
      const p = noteStep(pathLog(), ch.id, { [key]: n });
      if (inParts(ch) && ch.tx.every((t, i) => !t.w || p[noted('v', i)])) noteStep(pathLog(), ch.id, { v: 99 });
      save();
    };
    if (!parts.length) { save1(1); done(said); return; } // all these cards were deleted
    const { lines } = storyPart(ch, x.story, x.lines, k);
    const over = x.over || nextPart(parts, pathLog()[ch.id]?.[key]) < 0; // learned before: all parts once more
    const start = (n) => {
      const cards = parts[n]; const sure = new Set(); // "Sudah tahu"
      cards.forEach((c) => preloadSay(c.h, c.p));
      const many = new Set(x.album.map((c) => pictureOf(c.h))).size > 3;
      playStep({ ...x, lines, sure }, wordPlan(cards, Math.random, (c) => many && Boolean(pictureOf(c.h))), { again: (q) => q.t !== 'jodoh' && (q.tries || 0) < 2, bar: [...bar, n / parts.length, (n + 1) / parts.length], done: (results) => {
        // Tomorrow, or later when they were known and nothing was missed.
        const missed = new Set(results.filter((r) => r.ok === false && r.q.c).map((r) => r.q.c));
        cards.filter((c) => !c.reps).forEach((c) => Object.assign(c, schedule(c, sure.has(c) && !missed.has(c) ? 3 : 2)));
        said.push(...results);
        save1(over ? parts.length : n + 1);
        const next = over ? (n + 1 < parts.length ? n + 1 : -1) : nextPart(parts, n + 1);
        if (next < 0) done(said); else start(next);
      } });
    };
    start(over ? 0 : Math.max(0, nextPart(parts, pathLog()[ch.id]?.[key])));
  },
  /** Its patterns: what they mean, a sentence to change, and questions. */
  tata(x, bar, done) {
    const { ch, k } = x; const points = patternsOf(ch, k);
    const qs = points.flatMap((g) => [{ t: 'tata', g }, ...swapsOf(ch, g, points.length > 1 ? 1 : 2), ...g.x.map((ex) => ({ t: 'isi', p: g.p, ex }))]);
    playStep(x, qs, { again: (q) => (q.t === 'isi' || q.t === 'rangkai') && !q.tries, bar: [...bar, 0, 1], done: (results) => {
      points.forEach((g) => { gramLog()[g.p] ||= { at: Date.now() }; });
      const p = noteStep(pathLog(), ch.id, { [noted('g', k)]: 1 });
      if (inParts(ch) && ch.tx.every((_, i) => p[noted('g', i)] || !patternsOf(ch, i).length)) noteStep(pathLog(), ch.id, { g: 1 });
      save(); done(results);
    } });
  },
  /** A role in the dialogue. */
  peran(x, bar, done) {
    const { ch, k } = x; const own = ch.tx[k].rp && ROLES?.[ch.id];
    const { lines } = storyPart(ch, x.story, x.lines, k);
    const end = ch.c.slice(0, k + 1).reduce((a, b) => a + b, 0);
    const role = own ? roleOf(own, ch.r) : ch.tx[k].d ? rolePlan(lines, end > 9 ? x.lines.slice(0, end) : x.lines) : { turns: [] };
    playStep(x, role.turns.length ? [{ t: 'peran', part: role.part || lines, role, spec: own ? corner(own.pl, ch.n) : ch.tx[k].pl, n: role.turns.length }] : [], { bar: [...bar, 0, 1], done: (results) => {
      noteStep(pathLog(), ch.id, { [noted('p', k)]: 1 }); save(); done(results);
    } });
  },
};
/** The dialogues after the stories of HSK 5 and 6. */
let ROLES;
const loadRoles = async () => { ROLES ||= await loadOnce('roles.json'); };
/** The sentences to change that belong to a pattern (swap.json), each with a meaning to reach: two when the text has no other pattern. */
let SWAPS;
const loadSwaps = async () => { SWAPS ||= await loadOnce('swap.json'); };
function swapsOf(ch, g, many) {
  return ((SWAPS && SWAPS[`${ch.id}-${ch.g.indexOf(g) + 1}`]) || []).flatMap((table) => goalsOf(table, many).map((goal) => ({ t: 'rangkai', table, goal, tr: meantBy(table, goal) })));
}

/** The Pinyin or Hanzi lesson; `key` is where the chapter's progress keeps its stars. */
function writingLesson(x, key, title) {
  playStep(x, x.screens, { again: (q) => !q.tries, done: (results) => {
    const [right, asked] = firstTry(results); const stars = starsFor(right, asked);
    noteStep(pathLog(), x.ch.id, { [key]: stars }); save();
    finish(x, { stars, title, text: `${right} dari ${asked} soal langsung benar` });
  } });
}

const RUN = {
  /** The lesson of a text: the stages that are not finished yet, or all of them once more. */
  teks(x) {
    const { ch, k, name } = x;
    const p = pathLog()[ch.id] || {};
    const all = stagesOf(ch, k);
    // A role that was not played yet comes first when a finished text is opened again: whoever left before it does not start all over.
    x.over = lessonSteps(ch)[flowOf(ch).indexOf(name)] && (!all.includes('peran') || Boolean(p[noted('p', k)]));
    const open = x.over ? all : phasesLeft(ch, k);
    const total = [0, 0];
    const start = (i) => {
      if (i < open.length) {
        STAGE[open[i]](x, [all.map((s) => PHASE[s]), all.indexOf(open[i])], (results) => { firstTry(results).forEach((n, j) => { total[j] += n; }); start(i + 1); });
        return;
      }
      const stars = starsFor(...total);
      noteStep(pathLog(), ch.id, { [noted('s', k)]: stars }); save();
      const words = textCards(ch, k, x.cards); const { long } = stepName(ch, name);
      finish(x, { stars, title: `${long}${inParts(ch) ? ' selesai' : ''}`, text: [words.length ? `${words.length} kata baru` : '', total[1] ? `${total[0]} dari ${total[1]} langsung benar` : ''].filter(Boolean).join(' · '), words });
    };
    start(0);
  },
  pinyin: (x) => writingLesson(x, 'y', 'Pinyin selesai'),
  hanzi: (x) => writingLesson(x, 'z', 'Hanzi selesai'),
  kalimat(x) {
    const { build, say: aloud } = sentenceStep(x.ch, x);
    playStep(x, [...build.map((s) => ({ t: 'susun', s })), ...aloud.map((s) => ({ t: 'ucap', s }))], { again: (q) => !q.tries, done: (results) => {
      const [right, asked] = firstTry(results); const stars = starsFor(right, asked);
      noteStep(pathLog(), x.ch.id, { k: 1, sk: stars }); save();
      finish(x, { stars, title: 'Kalimat selesai', text: `${right} dari ${asked} kalimat langsung benar` });
    } });
  },
  tes(x) {
    const { ch, all } = x;
    const plan = testPlan(ch, x);
    readySents(plan.map((q) => q.s));
    playStep(x, plan, { done: (results) => {
      const right = results.filter((r) => r.ok).length;
      const pct = Math.round((right / results.length) * 100);
      const ok = pct >= LESSON_PASS;
      noteStep(pathLog(), ch.id, ok ? { t: pct, d: Date.now() } : { t: pct }); save();
      const wrong = results.filter((r) => !r.ok).map(({ q }) => {
        if (q.c) return `<li><div><span class="hz" style="font-size:22px">${hz(q.c)}</span> ${py(q.c.p)}</div><div class="m">${esc(q.c.m)}</div>${sayBtn(q.c.h, 'icon plain', q.c.p)}</li>`;
        const s = q.s || { zh: q.ex[0], words: q.ex[1], tr: q.ex[2], rec: exampleOf(q.p) };
        return `<li>${sentHtml(s.words)}<div class="m">${esc(s.tr)}</div>${sentBtn(s)}</li>`;
      });
      finish(x, { stars: ok ? starsOf('tes', { t: pct, d: 1 }) : 0, seal: ok, title: ok ? `Bab ${ch.n} selesai!` : 'Belum lulus',
        text: `Nilai ${pct}% · ${right} dari ${results.length} soal benar.${ok ? all.every(lessonPassed) ? ` Semua ${all.length} bab HSK ${ch.lv} sudah Anda selesaikan.` : '' : ` Bab ini selesai dengan nilai ${LESSON_PASS}%.`}`,
        go: ok ? afterChapter(ch, all) : ['Coba lagi', () => RUN.tes(x)],
        below: wrong.length ? `<div class="sec"><h2>Perlu diulang (${wrong.length})</h2><ul class="slist">${wrong.join('')}</ul></div>` : '' });
    } });
  },
};

/** One line of a story: a speech bubble with who says it, or told text. */
function lineHtml(l) {
  const kind = l.more ? ' more' : '';
  const text = (s) => `<p class="rtext hz" lang="zh-CN">${readWords(s.words, { showPy: true, tint: true })}</p><p class="rtr">${esc(s.tr)}</p>`;
  if (!l.who) return `<div class="line told${l.para ? ' para' : ''}${l.zh.includes('“') ? ' talk' : ''}"><div>${text(l)}</div>${sentBtn(l)}</div>`;
  const { name, hz: h } = l.who;
  const face = [...h][/^[小大老]/.test(h) ? 1 : 0]; // 小月 → 月, 王老师 → 王
  return `<div class="line said${h === '安妮' ? ' me' : ''}${kind}"><span class="ava hz" aria-hidden="true">${l.more ? '' : esc(zh(face))}</span>
    <div class="bub">${l.more ? '' : `<b>${esc(name.charAt(0).toUpperCase() + name.slice(1))}</b>`}${text(l)}</div>${sentBtn(l)}</div>`;
}
/** A chip that shows or hides something on the screens of a step, as the setting `key` says. */
const lessonChip = (key, label) => `<button type="button" class="chip" data-lesson="${key}" aria-pressed="${S.set[key] !== false}">${label}</button>`;
function bindLessonChips() {
  $$('[data-lesson]').forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.lesson;
    S.set[key] = S.set[key] === false; save();
    b.setAttribute('aria-pressed', S.set[key]);
    $('#stage').classList.toggle(key === 'readPy' ? 'nopy' : 'notr', !S.set[key]);
  }));
}

/** The verdict on an answer comes up from below, with the button that goes on: `inside` it, `below` it, or other words for it. */
function verdict(ok, inside, go, { below = '', right = 'Benar!', wrong = 'Belum tepat.', soft = false } = {}) {
  $('#fb').innerHTML = `<div class="feedback ${ok || soft ? 'ok' : 'bad'}">${ok ? right : wrong}${inside}</div>${below}
    <div class="row" style="margin-top:10px"><button type="button" class="btn primary grow" id="cont">Lanjut</button></div>`;
  $('#cont').addEventListener('click', () => { if (WHOLE.length && $('#stage.whole')) $('#fb').innerHTML = ''; go(); });
  $('#cont').focus({ preventScroll: true });
}
/**
 * A question with options: v = { body (what stands above them), opts (html), a (the number of the right one),
 * one (a single column) or cls ('one', 'two'), bind(), mark(ok), after(ok) → [in the verdict, under it] }.
 */
function askOptions(x, v) {
  $('#stage').innerHTML = `${x.head()}<div class="q">${v.body}
    <div class="opts ${v.cls || (v.one ? 'one' : '')}">${v.opts.map((o, k) => `<button type="button" class="opt" data-k="${k}"><kbd>${k + 1}</kbd><span>${o}</span></button>`).join('')}</div>
    <div id="fb" aria-live="polite"></div></div>`;
  bindLessonChips();
  v.bind?.();
  let done = false;
  $$('#stage .opt').forEach((b) => b.addEventListener('click', () => {
    if (done) return;
    done = true;
    const k = Number(b.dataset.k); const ok = k === v.a;
    $$('#stage .opt').forEach((o, n) => { o.disabled = true; if (n === v.a) o.classList.add('right'); else if (n === k) o.classList.add('wrong'); });
    x.mark(ok);
    if (v.mark) v.mark(ok); else { studied(ok ? 1 : 0, 1); save(); }
    const [inside = '', below = ''] = v.after(ok);
    verdict(ok, inside, x.next, { below });
  }));
}
/** A word was answered: it counts for its set, and for the words often wrong. */
const markWord = (c, ok) => { if (ok && !c.lv) c.lv = 1; drillMark(c, ok); };
/** A word asked by its meaning ('arti'), its sound ('suara') or from its meaning ('hanzi'). */
function askWord({ t, c, opts = null }, x) {
  const list = opts || wordChoices(t, c, x.pool);
  askOptions(x, {
    body: `<div class="prompt">${t === 'arti' ? `<span class="label">Pilih artinya</span>${grid(c)}${S.set.showPy ? `<div class="pyb">${py(c.p)}</div>` : ''}${sayBtn(c.h, undefined, c.p)}`
      : t === 'suara' ? `<span class="label">Dengarkan, lalu pilih kata yang Anda dengar</span>${playBtns(c)}`
        : `<span class="label">Pilih hanzinya</span>${cardImg(c)}<span class="mean">${esc(c.m)}</span>`}</div>`,
    opts: list.map((o) => (t === 'arti' ? esc(shortMeaning(o.m)) : `<span class="hz">${t === 'suara' ? esc(zh(o.h, o.p)) : hz(o)}</span>`)),
    a: list.indexOf(c),
    bind: () => { if (t === 'suara') { bindPlay(c); say(c.h, c.p); } },
    mark: (ok) => markWord(c, ok),
    after: () => { say(c.h, c.p); return [`<span class="ans"><span class="hz" style="font-size:22px">${hz(c)}</span> ${py(c.p)}: ${esc(c.m)}</span>`]; },
  });
}

/**
 * Someone says `words` ([[hanzi, pinyin], …]) into the microphone, with the button `btn`; a second tap ends it.
 * done(best): for every word whether it was heard. When nothing was understood a message says why.
 */
async function listenFor(btn, words, done) {
  if (btn.classList.contains('recording')) { hearStop?.(); return; }
  stopSpeech();
  btn.classList.add('recording');
  let guesses = []; let fail = null;
  try { guesses = await hearZh(); } catch (e) { fail = e; }
  btn.classList.remove('recording');
  if (!btn.isConnected) return;
  if (fail || !guesses.some((g) => heardHan(g))) { toast(hearErr(fail || { message: 'no-speech' }, 'lewati dulu')); return; }
  done(guesses.map((g) => heardWords(g, words, charReadings)).sort((a, b) => b.filter(Boolean).length - a.filter(Boolean).length)[0]);
}

const SCREEN = {
  arti: askWord, suara: askWord, hanzi: askWord,
  /** A text to read, line by line with its sound: lines `from` to `to`, up to the next question. The first ones stand under a picture of where it takes place. */
  baca({ from, to, about, spec }, x) {
    const lines = x.lines.slice(from, to);
    let n = 1;
    const label = () => (n < lines.length ? 'Berikutnya' : 'Lanjut');
    const speak1 = (l) => saySentence(l.zh, l.words, 0, l);
    $('#stage').innerHTML = `${from ? '' : `${vista(spec, x.ch.tx[x.k].by)}<div class="l-about"><small>${esc(about.kick)}</small><h2${about.t ? '' : ' class="hz" lang="zh-CN"'}>${esc(about.t ? about.ti : zh(about.ti))}</h2>${about.s ? `<p>${esc(about.s)}</p>` : ''}</div>`}
      <div class="tale" id="tale">${lineHtml(lines[0])}</div>
      <div id="fb" class="still"><div class="row">${lessonChip('readPy', 'Pinyin')}${lessonChip('babTr', 'Arti')}<button type="button" class="btn primary grow" id="cont">${label()}</button></div></div>`;
    bindLessonChips();
    speak1(lines[0]);
    $('#cont').addEventListener('click', () => {
      if (n >= lines.length) { x.next(); return; }
      const l = lines[n++];
      $('#tale').insertAdjacentHTML('beforeend', lineHtml(l));
      x.head(n - 1);
      $('#cont').textContent = label();
      $('#tale').lastElementChild.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
      speak1(l);
    });
    $('#cont').focus({ preventScroll: true });
  },
  /** A question about the story, which can be looked at again. `at` is the line that answers it. */
  paham({ q, o, a, at, upto }, x) {
    const order = shuffle(o.map((_, k) => k));
    askOptions(x, {
      one: true, opts: order.map((k) => esc(o[k])), a: order.indexOf(a),
      body: `<details class="rhelp"><summary>Lihat bacaan lagi</summary><div class="tale">${x.lines.slice(0, upto).map(lineHtml).join('')}</div></details><p class="ask">${esc(q)}</p>`,
      after: (ok) => (ok ? [] : [`<span class="ans">Jawabannya: ${esc(o[a])}</span>`, at ? `<div class="tale">${lineHtml(at)}</div>` : '']),
    });
  },
  /** A grammar point: its sentence in the story, a short explanation, and one question. */
  tata({ g }, x) {
    const [text, words, tr, keys] = g.ex;
    const line = x.lines[g.s]; const who = line?.who?.name;
    const order = shuffle([0, 1, 2]);
    const [zh1, words1] = g.q[1][0];
    askOptions(x, {
      one: true, opts: order.map((k) => sentHtml(g.q[1][k][1])), a: order.indexOf(0),
      body: `<section class="from"><div class="k"><span>Dari ${x.ch.tx[x.k].d ? 'dialog' : 'bacaan'}${who ? `: kata ${esc(who)}` : ''}</span>${lessonChip('readPy', 'Pinyin')}${sentBtn({ zh: text, words, voice: line?.voice, rec: line?.rec })}</div>
          <p class="rtext hz" lang="zh-CN">${readWords(words, { showPy: true, keys, tint: true })}</p><p class="m">${esc(tr)}</p></section>
        <div class="gexp"><h2 class="gti">${mixHz(g.w)}: ${mixHz(g.t)}</h2>${g.n.map((t) => `<p>${mixHz(t)}</p>`).join('')}<div class="gpat"><div>${mixHz(g.pat)}</div></div>
          <details class="rhelp" id="full"><summary>Penjelasan lengkap</summary><div></div></details></div>
        <p class="ask">${mixHz(g.q[0])}</p>`,
      bind: () => $('#full').addEventListener('toggle', async () => {
        const at = $('#full > div');
        const p = (await loadGrammar())?.pts.find((k) => k.id === g.p);
        if (!at || at.querySelector('.gex')) return; // tried again when it could not be loaded
        if (p) gramGlossary([p]);
        at.innerHTML = p ? `${p.note.map((t) => `<p>${mixHz(t)}</p>`).join('')}<ul class="gex">${p.ex.map((ex) => `<li><div class="rtext hz" lang="zh-CN">${gramEx(ex)}</div><div class="m">${esc(ex[2])}</div>${sentBtn({ zh: ex[0], words: ex[1], rec: exampleOf(p.id) })}</li>`).join('')}</ul>` : LESSON_FAIL;
      }),
      after: (ok) => { if (ok) { saySentence(zh1, words1, 0, { rec: exampleOf(g.p) }); return []; } return [`<span class="ans">Jawabannya: <span class="hz" lang="zh-CN">${esc(zh(zh1))}</span></span>`]; },
    });
  },
  /** A sentence with a gap where the grammar word belongs, or four orders of its words. */
  isi({ p, ex, ...q }, x) {
    const { opts, a } = q.opts ? q : optionsFor(ex);
    const s = { zh: ex[0], words: ex[1], tr: ex[2], rec: exampleOf(p) };
    askOptions(x, {
      body: gapPrompt(ex), cls: optsClass(opts), opts: opts.map(sentHtml), a,
      after: (ok) => { if ($('#stage .gq')) $('#stage .gq').innerHTML = gapHtml(ex, true); if (ok) saySentence(s.zh, s.words, 0, s); return ['', sentAnswer(s)]; },
    });
  },
  /** A sentence to understand by ear. */
  simak({ s, opts, a }, x) {
    askOptions(x, {
      one: true, opts: opts.map(esc), a,
      body: `<div class="prompt"><span class="label">Dengarkan kalimat, lalu pilih artinya</span>
        <div class="row" style="justify-content:center"><button type="button" class="btn primary big-say" id="play">${icon('sound')} Putar</button><button type="button" class="btn" id="slow">Pelan</button></div></div>`,
      bind: () => {
        $('#play').addEventListener('click', () => saySentence(s.zh, s.words, 0, s));
        $('#slow').addEventListener('click', () => saySentence(s.zh, s.words, 0.5, s));
        saySentence(s.zh, s.words, 0, s);
      },
      after: () => ['', sentAnswer(s)],
    });
  },
  susun: ({ s }, x) => askOrder(s, x),
  ...writing({ $, $$, esc, zh, mixHz, icon, shuffle, readWords, say, sayKey, saySentence, sentHtml, studied, save, askOptions, verdict, toast, loadWriter, toneOf: (p) => sylKeys(p)[0].slice(-1) }),
  ...screens({ $, $$, esc, zh, hz, py, icon, shuffle, readWords, lessonChip, bindLessonChips, sentBtn, say, saySentence, stopSpeech, studied, save, swipe, canHear, recBtns: (...a) => recBtns(...a), exHtml, EX_HANZI, cardImg, alike, shortMeaning, isWord, askOptions, markWord, listenFor, verdict, fit: () => underHead($('#stage')) }),
  /** A sentence to say. The recognizer shows which words it heard; without one it is recorded and compared. */
  ucap({ s }, x) {
    let listening = false; let over = false;
    const stage = $('#stage');
    const record = `<div class="row" style="justify-content:center">${recBtns(s.zh)}</div>`;
    const words = (heard) => s.words.map(([w, p], k) => (isWord([w]) ? `<ruby${heard ? ` class="${heard[k] ? 'heard' : 'unheard'}"` : ''}>${esc(zh(w, p))}<rt><span>${esc(p)}</span></rt></ruby>` : markOf(w))).join('');
    stage.innerHTML = `${x.head()}<div class="q"><div class="prompt"><span class="label">Dengarkan, lalu ucapkan kalimat ini</span>
        <p class="sent hz gq" lang="zh-CN" id="line">${words()}</p><p class="trq">${esc(s.tr)}</p>
        <div class="row" style="justify-content:center"><button type="button" class="btn" id="play">${icon('sound')} Putar</button><button type="button" class="btn" id="slow">Pelan</button></div></div>
      <div id="aloud">${canHear() ? `<button type="button" class="btn primary wide big-say" id="speak">${icon('mic')} <span>Ucapkan</span></button>` : record}</div>
      <p id="heard" class="heardas" aria-live="polite"></p></div>
      <div id="fb" class="still"><div class="row"><button type="button" class="btn grow" id="cont">${canHear() ? 'Lewati' : 'Lanjut'}</button></div></div>`;
    $('#play').addEventListener('click', () => saySentence(s.zh, s.words, 0, s));
    $('#slow').addEventListener('click', () => saySentence(s.zh, s.words, 0.5, s));
    $('#cont').addEventListener('click', () => { over = true; hearStop?.(); x.next(); });
    if (!canHear()) $('#cont').classList.add('primary');
    saySentence(s.zh, s.words, 0, s);
    const button = (on, label) => { listening = on; $('#speak').classList.toggle('recording', on); $('#speak span').textContent = label; };
    $('#speak')?.addEventListener('click', async () => {
      if (listening) { hearStop?.(); return; }
      stopSpeech();
      button(true, 'Mendengarkan…');
      const waits = () => !over && stage.isConnected;
      let guesses = []; let fail = null;
      try { guesses = await hearZh(); } catch (e) { fail = e; }
      if (!waits()) return;
      if (fail?.message === 'unavailable') { $('#aloud').innerHTML = record; $('#cont').textContent = 'Lanjut'; $('#cont').classList.add('primary'); toast(hearErr(fail, 'rekam dan bandingkan')); return; }
      button(false, 'Ucapkan lagi');
      const best = guesses.map((g) => heardWords(g, s.words, charReadings)).sort((a, b) => b.filter(Boolean).length - a.filter(Boolean).length)[0];
      if (fail || !guesses.some((g) => heardHan(g))) { toast(hearErr(fail || { message: 'no-speech' }, 'lewati dulu')); return; }
      const missed = s.words.filter((w, k) => isWord(w) && !best[k]).map(([w, p]) => zh(w, p));
      $('#line').innerHTML = words(best);
      $('#heard').innerHTML = missed.length ? `Belum terdengar: <span class="hz" lang="zh-CN">${esc([...new Set(missed)].join('、'))}</span>` : `${icon('check')} Semua kata terdengar.`;
      $('#heard').classList.toggle('ok', !missed.length);
      if (!missed.length) { studied(1, 1); save(); }
      $('#speak').classList.remove('primary');
      $('#cont').textContent = 'Lanjut'; $('#cont').classList.add('primary');
    });
  },
};

/* ---------- record and compare pronunciation ---------- */

const recs = new Map(); // text → object URL of the last recording (this visit only)
let recNow = null;
/** The screen is left while recording: the recording is not kept. */
function dropRec() { if (recNow) { recNow.dropped = true; recNow.stop(); } }
let recAsked = false; // the microphone is being opened: a second tap must not start another recording
function recInner(text) {
  const has = recs.has(text);
  return `${toneFb(text)}<button type="button" class="btn" data-rec="${esc(text)}">${icon('mic')} ${has ? 'Rekam ulang' : 'Rekam suara saya'}</button>${has ? `<button type="button" class="btn" data-recplay="${esc(text)}">${icon('sound')} Rekaman saya</button><button type="button" class="btn" data-reccmp="${esc(text)}">Bandingkan</button>` : ''}`;
}
const recBtns = (text, p = '') => `<span class="rec" data-rec-for="${esc(text)}"${p ? ` data-rec-py="${esc(p)}"` : ''}>${recInner(text)}</span>`;
function refreshRec(text) {
  document.querySelectorAll('[data-rec-for]').forEach((el) => { if (el.dataset.recFor === text) el.innerHTML = recInner(text); });
}
function playRec(text) {
  const url = recs.get(text);
  if (!url) return Promise.resolve();
  return new Promise((resolve) => {
    const a = new Audio(url);
    a.onended = resolve; a.onerror = resolve;
    a.play().catch(() => { toast('Rekaman tidak dapat diputar.'); resolve(); });
  });
}
async function toggleRec(text, btn) {
  if (recNow) { recNow.stop(); return; }
  if (recAsked) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('Perangkat ini tidak mendukung perekaman suara.'); return; }
  let stream;
  recAsked = true;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
    toast(NATIVE ? 'Izin mikrofon ditolak. Izinkan mikrofon untuk Xiaoka di Setelan ponsel.' : 'Izin mikrofon ditolak. Izinkan mikrofon untuk situs ini di pengaturan peramban.');
    return;
  } finally { recAsked = false; }
  if (!btn.isConnected) { stream.getTracks().forEach((t) => t.stop()); return; } // left the screen meanwhile
  const mr = new MediaRecorder(stream);
  const chunks = [];
  mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const limit = setTimeout(() => { if (mr.state === 'recording') mr.stop(); }, 10_000);
  mr.onstop = () => {
    clearTimeout(limit);
    stream.getTracks().forEach((t) => t.stop());
    recNow = null;
    if (mr.dropped) return;
    if (chunks.length) {
      if (recs.has(text)) URL.revokeObjectURL(recs.get(text));
      const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
      recs.set(text, URL.createObjectURL(blob));
      const p = btn.closest('[data-rec-py]')?.dataset.recPy;
      if (p) { recTone.set(text, { busy: true }); hearRec(text, p, blob); }
    }
    refreshRec(text);
    playRec(text);
  };
  recNow = mr;
  mr.start();
  btn.classList.add('recording');
  btn.innerHTML = `${icon('stop')} Berhenti`;
}
app.addEventListener('click', (e) => {
  const r = e.target.closest('[data-rec], [data-recplay], [data-reccmp]');
  if (!r) return;
  e.preventDefault();
  if (r.dataset.rec !== undefined) toggleRec(r.dataset.rec, r);
  else if (r.dataset.recplay !== undefined) playRec(r.dataset.recplay);
  else {
    const p = r.closest('[data-rec-py]')?.dataset.recPy;
    (async () => { await (p ? say(r.dataset.reccmp, p) : speak(r.dataset.reccmp)); await playRec(r.dataset.reccmp); })();
  }
});

/* ---------- tone feedback on a recording (lib/tone.js) ---------- */

const recTone = new Map(); // text → { busy } | { keys, want, got } | { fail } | { noisy }
/** The recording at 16 kHz mono, then the tone of each syllable. Runs on the device only. */
async function hearRec(text, p, blob) {
  const keys = sylKeys(p);
  const done = (r) => { recTone.set(text, r); refreshRec(text); };
  if (!keys.length || keys.length > 6) { recTone.delete(text); refreshRec(text); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    const buf = await ac.decodeAudioData(await blob.arrayBuffer());
    ac.close?.();
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(buf.duration * 16000)), 16000);
    const src = off.createBufferSource();
    src.buffer = buf; src.connect(off.destination); src.start();
    const x = (await off.startRendering()).getChannelData(0);
    if (signalToNoise(x, 16000) < MIN_SNR) { done({ noisy: true }); return; }
    const got = hearTones(x, 16000, keys.length);
    done(got ? { keys, want: spokenTones(text, keys), got, p } : { fail: true });
  } catch (e) { done({ fail: true }); }
}
// Ideal pitch shapes in semitones from the middle of the voice (Chao's 55, 35, 214, 51); a 3rd
// tone before another syllable is the low "half third".
const TONE_SHAPE = { 1: [3, 3, 3, 3, 3, 3, 3, 3], 2: [-1, -0.7, -0.2, 0.6, 1.6, 2.7, 3.8, 4.5], 3: [-1, -2.5, -4, -5, -5, -4, -2, 0.5], 4: [5, 4.6, 3.8, 2.6, 1, -0.8, -2.5, -4] };
const HALF3 = [-1.5, -2.5, -3.5, -4.3, -4.8, -5, -5, -5];
const toneY = (v) => (24 - Math.max(-8, Math.min(8, v)) * 2.5).toFixed(1);
const tonePath = (c) => c.map((v, i) => `${i ? 'L' : 'M'}${(4 + i * 7.43).toFixed(1)} ${toneY(v)}`).join(' ');
function toneFb(text) {
  const r = recTone.get(text);
  if (!r) return '';
  if (r.busy) return '<div class="tonefb"><p class="muted">Menilai nada…</p></div>';
  if (r.noisy) return '<div class="tonefb"><p class="muted">Terlalu bising untuk menilai nada: suara latar hampir sekeras suara Anda. Rekam lagi di tempat yang lebih tenang, sedikit lebih dekat ke mikrofon.</p></div>';
  if (r.fail) return '<div class="tonefb"><p class="muted">Nada belum bisa dinilai: suara kurang jelas atau jumlah suku katanya tidak terbaca. Rekam lagi lebih dekat ke mikrofon, di tempat yang tenang.</p></div>';
  const n = r.keys.length;
  const syl = syllables(r.p).map((x) => x.text);
  let right = 0; let judged = 0;
  const cells = r.want.map((w, i) => {
    const g = r.got[i];
    const ideal = w === 3 && i < n - 1 ? HALF3 : TONE_SHAPE[w];
    let cls = 'na'; let note = 'nada ringan';
    if (w !== 5) {
      judged++;
      if (g.tone === w) { cls = 'ok'; note = 'tepat'; right++; }
      // Unclear, not wrong: no pitch, 3 and 4 inside a word (both low or falling there), or a shape
      // near a boundary that could still be the expected tone (lib/tone.js alternatives).
      else if (!g.tone || (n > 1 && [3, 4].includes(w) && [3, 4].includes(g.tone)) || g.alt?.includes(w)) { cls = 'warn'; note = 'kurang jelas'; }
      else { cls = 'bad'; note = `terdengar nada ${g.tone}`; }
    }
    return `<figure class="tf ${cls}"><svg viewBox="0 0 60 48" aria-hidden="true">${ideal ? `<path class="ideal" d="${tonePath(ideal)}"/>` : ''}${g.contour ? `<path class="you" d="${tonePath(g.contour)}"/>` : ''}</svg>
      <figcaption><b>${esc(syl[i] || r.keys[i])}</b> ${w === 5 ? '' : `nada ${w}`}<span>${note}</span></figcaption></figure>`;
  }).join('');
  return `<div class="tonefb" role="status"><p class="tfh"><b>Perkiraan nada: ${right} dari ${judged} tepat</b></p><div class="tfrow">${cells}</div>
    <p class="muted tfnote">Garis putus-putus: bentuk nada yang diharapkan. Garis tebal: nada Anda. Ini perkiraan dari tinggi-rendah suara saja, bukan penilaian bunyi huruf. “Kurang jelas” berarti bentuk nadanya di antara dua nada. Hasilnya bisa keliru, terutama bila ada orang lain berbicara di dekat Anda.</p></div>`;
}

/* ---------- word detail: readings, components, related words ---------- */

let INFO = null;
async function loadInfo() {
  if (INFO) return INFO;
  try { const r = await fetch('hanzi-info.json'); INFO = r.ok ? await r.json() : {}; } catch (e) { INFO = {}; }
  return INFO;
}
// Ideographic description characters describe the layout, not a component.
const IDC = /[⿰-⿿？]/u;
/** A CC-CEDICT reading: pinyin, then its meanings as a numbered list (they are split by " / "). */
const senses = (e, say) => {
  const list = String(e.m).split(' / ').filter(Boolean);
  return `<div class="senses"><div class="wl">${say ? sayBtn(e.h, 'icon plain', e.p) : ''}<b>${py(e.p)}</b></div>${list.length > 1 ? `<ol>${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : `<p>${esc(list[0] || '')}</p>`}</div>`;
};
const parsed = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
/** An element without what is in it, as text; '' when words stand in it directly, beside its elements. */
const shell = (el) => ([...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) ? '' : el.cloneNode(false).outerHTML);
/**
 * Brings `el`, drawn from `old`, to what `now` says, and touches only what differs between the two: what goes on in the
 * rest, such as a recording, is not cut off. What is new fades in.
 */
function refill(el, old, now) {
  const a = [...old.children]; const b = [...now.children]; const live = [...el.children];
  let head = 0; while (head < a.length && head < b.length && a[head].isEqualNode(b[head])) head++;
  let tail = 0; while (tail < Math.min(a.length, b.length) - head && a[a.length - 1 - tail].isEqualNode(b[b.length - 1 - tail])) tail++;
  const next = live[a.length - tail] || null;
  for (let k = head; k < Math.max(a.length, b.length) - tail; k++) {
    const was = k < a.length - tail ? live[k] : null; const is = k < b.length - tail ? b[k] : null;
    if (was && is && is.children.length && shell(is) && shell(is) === shell(a[k])) refill(was, a[k], is);
    else {
      if (is) { el.insertBefore(is, was || next); move(is, [{ opacity: 0 }, { opacity: 1 }], 160); }
      if (was) was.remove();
    }
  }
}
// The word page has four tabs: meaning, hanzi, related words, example sentences from the readers.
let wordTab = { h: '', tab: 'dict' };
function wordView(_, raw, again = false) {
  const h = decodeURIComponent(raw || '');
  histAdd(h);
  if (wordTab.h !== h) wordTab = { h, tab: 'dict' };
  const tab = wordTab.tab;
  const entries = WORDS.filter((w) => w.h === h);
  // Readings that differ only in tone marks (xuéshēng / xuésheng) are one line, as in the word popup.
  const ced = (CEDIX?.get(h) || []).filter((e) => e.h === h);
  // Words outside the HSK list and the user's sets come from the full dictionary (CC-CIDICT).
  // A word only kept from the dictionary (set Kata dari kamus) still shows its dictionary entry.
  // For an HSK word, the dictionary's fuller list of meanings is shown below as "Arti lain".
  const fromDict = DICT?.has(h) && !(entries.length && entries.every((w) => w.dict) && ced.length);
  const readings = fromDict ? DICT.get(h).map(([p, m]) => ({ h, p, m })) : ced;
  const more = fromDict ? ced : [];
  const saved = isKept(h);
  const lib = entries.find((w) => w.deck && !w.own);
  const libSet = lib && S.library.find((e) => e.id === lib.deck);
  const owned = lib && S.decks.find((d) => d.src === lib.deck);
  const first = readings[0] || { h, p: '' };
  const chars = [...h].filter((ch) => /\p{Script=Han}/u.test(ch));
  const known = readings.length > 0 || cedFail || Boolean(WORDS.length && CED); // else its readings are still on the way, and its buttons come with them
  const gloss = (ch) => {
    const w = WORDS.find((x) => x.h === ch) || CEDIX?.get(ch)?.find((e) => e.h === ch);
    return w ? `<span class="p">${py(w.p)}</span> <span class="m">${esc(w.m)}</span>${w.en ? ' <span class="tag">EN</span>' : ''}` : '';
  };
  const charBlock = (ch) => {
    const [ids = '', radical = '', sem = '', pho = ''] = INFO?.[ch] || [];
    const parts = [...ids].filter((x) => !IDC.test(x) && x !== ch);
    const role = (x) => (x === sem ? 'makna' : x === pho ? 'bunyi' : x === radical ? 'radikal' : '');
    const rel = wordsWithChar(WORDS, ch, h, 12);
    return `<div class="q charinfo"><div class="row" style="align-items:center;gap:14px"><a class="hz big1 plainlink" href="${wordHref(ch)}">${hz({ h: ch, p: WORDS.find((x) => x.h === ch)?.p || '' })}</a><div>${gloss(ch) || '<span class="muted">Belum ada di kamus sebagai kata tunggal.</span>'}
      ${radical ? `<div class="muted" style="font-size:14px">Radikal: <span class="hz">${esc(radical)}</span></div>` : ''}</div></div>
      ${parts.length ? `<div><h2>Komponen</h2><ul class="parts">${parts.map((x) => `<li><span class="pt"><span class="hz">${esc(x)}</span>${role(x) ? `<span class="tag">${role(x)}</span>` : ''}</span>${gloss(x) ? `<span>${gloss(x)}</span>` : ''}</li>`).join('')}</ul></div>` : ''}
      ${rel.length ? `<div><h2>Kata lain dengan <span class="hz">${esc(ch)}</span></h2><ul class="terms">${rel.map((w) => wordRow(w)).join('')}</ul></div>` : ''}</div>`;
  };
  const tabs = [['dict', 'Arti'], ['chars', 'Hanzi'], ['words', 'Kata'], ['sents', 'Contoh']];
  const tabBar = `<div class="seg wtabs" role="tablist" aria-label="Bagian halaman kata">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>`;
  let pane = '';
  if (tab === 'dict') {
    pane = `${readings.length ? '' : !WORDS.length || !CED ? `<p class="muted">${cedNote('Kamus sedang dimuat…')}</p>` : '<p class="muted">Kata ini belum ada di kamus.</p>'}
    <div class="q worddet"><div class="hzbig hz">${hz(first)}</div>
      ${readings.map((r) => (r.ced ? senses(r, readings.length > 1) : `<div class="wl">${readings.length > 1 ? sayBtn(h, 'icon plain', r.p) : ''}<b>${py(r.p)}</b> ${esc(r.m)}</div>`)).join('')}
      ${readings.length > 1 ? '<p class="help" style="text-align:center">Kata ini punya lebih dari satu bacaan. Ketuk ikon suara di samping bacaan yang ingin didengar.</p>' : ''}
      ${known ? `<div class="row" style="justify-content:center">${readings.length > 1 ? '' : sayBtn(h, 'btn', first.p)}${recBtns(h, readings.length === 1 ? first.p : '')}${lib ? `<span class="tag">${levelOf(lib.deck)}</span>` : ''}</div>` : ''}
      ${libSet ? `<p class="help">Termasuk dalam <b>${esc(libSet.title)}</b>.</p>${owned ? `<a class="btn" href="#deck/${esc(owned.id)}">Buka set ini</a>` : `<button type="button" class="btn" id="addch">Tambahkan set ini</button>`}` : ''}
      ${entries.some((w) => w.ex) ? exOf(entries.find((w) => w.ex)) : ''}
      ${readings[0]?.ced ? `<p class="help">Kata di luar HSK. ${readings.some((r) => r.en) ? 'Arti bahasa Inggris dari CC-CEDICT; terjemahan Indonesianya belum ada.' : readings.some((r) => r.xk) ? 'Tidak ada di CC-CIDICT; arti diterjemahkan Xiaoka dari CC-CEDICT.' : readings.every((r) => r.added) ? 'Ditambahkan oleh Xiaoka.' : 'Arti dari kamus CC-CIDICT (terjemahan komunitas).'}</p>` : ''}
      ${readings.length ? `<button type="button" class="btn${saved ? '' : ' primary'}" data-keep="${esc(h)}" data-kp="${esc(first.p)}" data-km="${esc(readings.map((r) => r.m).join('; '))}" aria-haspopup="dialog">${icon(saved ? 'check' : 'plus')} ${saved ? 'Ubah set' : 'Simpan sebagai kartu'}</button>
      ${saved ? `<p class="help">Tersimpan di ${setsWith(h).map((x) => `<a href="#deck/${esc(x.id)}"><b>${esc(x.title)}</b></a>`).join(', ')}.</p>` : ''}` : ''}
    </div>
    ${more.length && !more.every((e) => readings.some((r) => r.m === e.m)) ? `<div class="q"><h2>Arti lain di kamus</h2>${more.map((e) => senses(e, false)).join('')}<p class="help">Sumber: ${more.some((e) => !e.en && !e.xk) ? 'CC-CIDICT (Harmony Mandarin dan komunitas), dari ' : more.some((e) => e.xk) ? 'terjemahan Xiaoka dari ' : ''}CC-CEDICT; CC BY-SA 4.0.</p></div>` : ''}`;
  } else if (tab === 'chars') {
    pane = `${chars.map(charBlock).join('')}
    ${INFO ? '<p class="help">Data komponen: Make Me A Hanzi (LGPL). Peran “makna” dan “bunyi” hanya tersedia untuk sebagian hanzi.</p>' : ''}`;
  } else if (tab === 'words') {
    const list = wordsContaining(WORDS, CED, h, 80);
    pane = list.length ? `<h2 class="sub">Kata yang memuat <span class="hz">${esc(zh(h))}</span>: ${list.length}${list.length >= 80 ? '+' : ''}</h2><ul class="terms">${list.map((w) => wordRow(w)).join('')}</ul>${CED ? '' : `<p class="muted">${cedNote('Kamus lengkap sedang dimuat…')}</p>`}`
      : `<div class="empty"><p>${CED ? 'Belum ada kata lain yang memuat kata ini.' : cedNote('Kamus lengkap sedang dimuat…')}</p></div>`;
  } else if (!READINGS) pane = `<p class="muted">${again && !loads['readings.json'] ? 'Kalimat belum dapat dimuat. Periksa koneksi internet, lalu coba lagi.' : 'Kalimat sedang dimuat…'}</p>`;
  else {
    const list = sentencesWith(READINGS, h, 40);
    const mark = (words) => words.map(([w]) => (w === h ? `<b class="hit">${esc(zh(w))}</b>` : esc(zh(w)))).join('');
    const pin = (words) => words.map(([, p]) => p).join(' ').replace(/\s+([,.!?;:])/g, '$1');
    pane = list.length ? `<h2 class="sub">${list.length >= 40 ? '40 kalimat pertama' : `${list.length} kalimat`} dari Bacaan</h2><ul class="sents">${list.map((x) => `<li class="q"><div class="hz sentline" lang="zh-CN">${mark(x.words)}</div><div class="expy">${esc(pin(x.words))}</div><div class="m">${esc(x.tr)}</div>
      <div class="row">${sayBtn(x.zh, 'icon plain', '', x)}<a class="muted" href="#readp/${esc(x.id)}">${x.lv ? `HSK ${x.lv} · ` : ''}<span class="hz">${esc(zh(x.t))}</span></a></div></li>`).join('')}</ul>`
      : '<div class="empty"><p>Kata ini belum muncul di bacaan bertingkat.</p></div>';
  }
  if (again && pane === wordTab.pane) return undefined;
  if (again) refill($('.page'), parsed(tabBar + wordTab.pane), parsed(tabBar + pane));
  else {
    app.innerHTML = `${top(h, { kicker: 'Kata', back: '#search' })}<div class="page stack">${tabBar}${pane}</div>`;
    $$('[data-tab]').forEach((b) => b.addEventListener('click', () => { wordTab.tab = b.dataset.tab; wordView(null, raw); window.scrollTo(0, 0); }));
    // The tabs stay in view under the (sticky) header while a long list scrolls.
    underHead($('.wtabs'));
  }
  wordTab.pane = pane;
  const add = $('#addch');
  if (add) add.onclick = async () => {
    add.disabled = true;
    try {
      const deck = deckFromFile(await fetchSet(libSet));
      if (!S.decks.some((d) => d.src === libSet.id)) S.decks.push(deck);
      S.removed = S.removed.filter((x) => x !== libSet.id);
      save();
      wordsChanged();
      toast(`${libSet.title} berhasil ditambahkan.`);
      wordView(null, raw);
    } catch (err) { toast(`Gagal menambahkan: ${err.message}`); add.disabled = false; }
  };
  // What is not loaded yet comes in the background and is filled in once it is here (offline the page stays as it is).
  const fill = (loaded) => loaded.then(() => { if (location.hash === wordHref(h)) wordView(null, raw, true); });
  if (!CED) fill(loadCedict());
  const need = [!WORDS.length && dictReady, tab === 'chars' && !INFO && loadInfo(), tab === 'sents' && !READINGS && loadReadings()].filter(Boolean);
  return need.length ? fill(Promise.all(need)) : undefined;
}

/* ---------- statistics ---------- */

function statsView() {
  const log = allLogs(S);
  const day = (n) => addDays(localDay(), -n);
  const days = Array.from({ length: 30 }, (_, k) => day(29 - k));
  const rows = days.map((d) => ({ d, n: log[d]?.[0] || 0, ok: log[d]?.[1] || 0 }));
  const total = rows.reduce((a, r) => a + r.n, 0);
  const right = rows.reduce((a, r) => a + r.ok, 0);
  const active = rows.filter((r) => r.n).length;
  const max = Math.max(10, ...rows.map((r) => r.n));
  const fmt = (d) => new Date(`${d}T12:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  const dayOf = (k) => (k === 29 ? 'Hari ini' : fmt(days[k]));
  const told = ({ n, ok }) => (n ? `${n} jawaban, ${Math.round((ok / n) * 100)}% benar` : 'tidak ada jawaban');
  const bars = `<p class="dayline" id="dayline"></p><div class="chart">
    <div class="bars" id="bars" tabindex="0" role="slider" aria-label="Jawaban per hari, 30 hari terakhir" aria-valuemin="0" aria-valuemax="29">${rows.map((r) => `<div class="bcol"><i style="height:${(r.n / max) * 100}%"></i></div>`).join('')}</div>
    <div class="axis"><span>${fmt(days[0])}</span><span>Hari ini</span></div></div>`;
  // Forecast: cards due on each of the next 7 days (overdue cards count for today).
  const cards = allCards();
  const end = (k) => { const t = new Date(); t.setHours(24, 0, 0, 0); t.setDate(t.getDate() + k); return t.getTime(); };
  const seen = cards.filter((c) => !isNew(c));
  const fc = Array.from({ length: 7 }, (_, k) => seen.filter((c) => c.due < end(k) && (k === 0 || c.due >= end(k - 1))).length);
  const fmax = Math.max(5, ...fc);
  const wd = (k) => (k === 0 ? 'Hari ini' : k === 1 ? 'Besok' : new Date(end(k) - 1).toLocaleDateString('id-ID', { weekday: 'short' }));
  // Mastery per HSK level, against the whole level in the library.
  const levels = [1, 2, 3, 4, 5, 6].map((lv) => {
    const all = S.library.filter((e) => e.group === `HSK ${lv}`).reduce((a, e) => a + (e.count || 0), 0);
    const mine = S.decks.filter((d) => String(d.src || '').startsWith(`hsk${lv}-`)).flatMap((d) => d.cards);
    return { lv, all, added: mine.length, m: mine.filter(isMastered).length };
  });
  const own = S.decks.filter((d) => !String(d.src || '').startsWith('hsk')).flatMap((d) => d.cards);
  // The chapters of Belajar: how many of each level are passed, and the stars earned there.
  const path = pathLog();
  const ways = Object.entries(CHAPTERS).map(([lv, [, n]]) => ({ lv, n, done: passedIn(lv, path), stars: starsIn(lv, path) }));
  const way = ({ lv, n, done, stars }) => `<a class="wayring" href="#bab/${lv}" aria-label="HSK ${lv}: ${done} dari ${n} bab lulus, ${stars} bintang">${pixelOn() ? `<b>HSK ${lv}</b><i class="pbar"><b style="width:${Math.round((done / n) * 100)}%"></b></i>` : `<span class="wr"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" pathLength="100"/>${done ? `<circle class="got" cx="32" cy="32" r="27" pathLength="100" stroke-dasharray="${(done / n) * 100} 100"/>` : ''}</svg><b><i>HSK</i>${lv}</b></span>`}
      <span>${done} dari ${n}</span><small class="${stars ? 'some' : ''}">${icon('star')}${stars}</small></a>`;
  const begun = ways.some((w) => w.done || w.stars);
  const meter = (label, m, n, added) => `<div class="meter"><div class="mh"><b>${label}</b><span>${m} dari ${n} dikuasai</span></div>
    <div class="bar-p" aria-hidden="true"><i style="width:${n ? (m / n) * 100 : 0}%"></i><i style="width:${n ? ((added - m) / n) * 100 : 0}%"></i></div></div>`;
  app.innerHTML = `${top('Statistik', { back: '#' })}<div class="page" style="display:flex;flex-direction:column;gap:14px">
    <div class="stats3">
      <div><b>${streakNow()}</b><span>hari beruntun</span></div>
      <div><b>${total}</b><span>jawaban, 30 hari</span></div>
      <div><b>${total ? `${Math.round((right / total) * 100)}%` : '–'}</b><span>jawaban benar</span></div></div>
    ${S.streak.best ? `<p class="help" style="margin:-6px 0 0">Rekor beruntun terpanjang Anda: ${esc(S.streak.best)} hari.</p>` : ''}
    ${begun || total || seen.length ? `<div class="q"><h2 class="sub" style="margin:0">Bab yang lulus</h2><div class="wayrings">${ways.map(way).join('')}</div></div>` : ''}
    ${!total && !seen.length ? `<div class="empty card">${emptyArt('tidur', '始')}<p><b>Belum ada catatan belajar.</b><br>Jawab beberapa kartu, lalu grafik aktivitas dan jadwal ulasan Anda akan muncul di sini.</p><a class="btn primary" href="#review/all">Mulai belajar</a></div>` : `
    <div class="q"><h2 class="sub" style="margin:0">Aktivitas 30 hari terakhir</h2>
      ${total ? bars : '<p class="muted">Belum ada catatan. Statistik mulai tercatat setelah Anda menjawab kartu di mode mana pun.</p>'}
      ${total ? `<p class="help">Anda belajar pada ${active} dari 30 hari terakhir. Sentuh grafik untuk melihat hari lain.</p>` : ''}</div>
    <div class="q"><h2 class="sub" style="margin:0">Jadwal ulasan 7 hari ke depan</h2>
      <div class="fc">${fc.map((n, k) => `<div><span class="muted">${wd(k)}</span><div class="bar-p" aria-hidden="true"><i style="width:${(n / fmax) * 100}%"></i></div><b>${n}</b></div>`).join('')}</div></div>`}
    <div class="q"><h2 class="sub" style="margin:0">Penguasaan per tingkat HSK</h2>
      <div class="legend2"><span><i></i>Dikuasai</span><span><i class="add"></i>Sudah ditambahkan, belum dikuasai</span></div>
      ${levels.map((l) => meter(`HSK ${l.lv}`, l.m, l.all || LEVEL_WORDS[l.lv - 1], l.added)).join('')}
      ${own.length ? meter('Set buatan Anda', own.filter(isMastered).length, own.length, own.length) : ''}
      <p class="help">Sebuah kartu dianggap dikuasai setelah dijawab benar dalam mode Belajar atau berselang ulasan minimal 21 hari.</p></div>
  </div>`;
  const chart = $('#bars');
  if (!chart) return;
  let on = -1;
  const pick = (k) => {
    k = Math.max(0, Math.min(29, k));
    if (k === on) return;
    on = k;
    $$('.bcol').forEach((b, j) => b.classList.toggle('on', j === k));
    $('#dayline').innerHTML = `<b>${dayOf(k)}</b>: ${told(rows[k])}`;
    chart.setAttribute('aria-valuenow', k);
    chart.setAttribute('aria-valuetext', `${dayOf(k)}: ${told(rows[k])}`);
  };
  const under = (e) => { const r = chart.getBoundingClientRect(); pick(Math.floor(((e.clientX - r.left) / r.width) * 30)); };
  chart.addEventListener('pointerdown', under);
  chart.addEventListener('pointermove', under);
  chart.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: on - 1, ArrowDown: on - 1, ArrowRight: on + 1, ArrowUp: on + 1, Home: 0, End: 29 }[e.key];
    if (to !== undefined) { e.preventDefault(); pick(to); }
  });
  pick(29);
}

/* ---------- daily reminder (Android) ---------- */

const NOTIF = () => Plugins.LocalNotifications;
/** Schedules one reminder per day for the next 7 days, each saying how many cards are due then. */
async function scheduleReminders() {
  const LN = NOTIF();
  if (!NATIVE || !LN) return;
  try {
    const pending = await LN.getPending();
    if (pending.notifications?.length) await LN.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    if (!S.set.remind) return;
    const [hh, mm] = String(S.set.remindAt || '19:00').split(':').map(Number);
    const cards = allCards();
    const fresh = Math.min(cards.filter(isNew).length, S.set.newLimit);
    const list = [];
    for (let k = 0; k < 7; k++) {
      const at = new Date(); at.setDate(at.getDate() + k); at.setHours(hh, mm, 0, 0);
      if (at <= new Date()) continue;
      const due = cards.filter((c) => !isNew(c) && c.due <= at.getTime()).length;
      if (!due && !fresh) continue;
      list.push({ id: 100 + k, title: 'Waktunya belajar Mandarin', body: due ? `${due} kartu perlu diulas hari ini.` : `${fresh} kata baru siap dipelajari.`, schedule: { at, allowWhileIdle: true } });
    }
    if (list.length) await LN.schedule({ notifications: list });
  } catch (e) { /* reminders are best effort */ }
}

/* ---------- widget "Kata hari ini" (Android) ---------- */

// The widget shows one of these words each day (it picks by date itself), and counts the due
// times to show how many cards need review. Sent whenever the app goes to the background.
function pushWidget() {
  const W = Plugins.KartuWidget;
  if (!NATIVE || !W) return;
  const cards = allCards().filter((c) => c.h && c.m);
  const seen = new Set();
  const pick = [];
  const add = (list) => { for (const c of list) { if (pick.length >= 30) return; if (!seen.has(c.h)) { seen.add(c.h); pick.push({ h: c.h, p: c.p, m: c.m }); } } };
  add(cards.filter((c) => c.reps && !isMastered(c)));
  add(cards.filter(isNew));
  add(cards);
  const dues = cards.filter((c) => !isNew(c)).map((c) => c.due || 0).sort((a, b) => a - b).slice(0, 3000);
  W.update({ words: JSON.stringify(pick), dues: JSON.stringify(dues) }).catch(() => {});
}

/* ---------- settings ---------- */

/* ---------- sinkronisasi lewat Google Drive ---------- */

// The sync file lives in the app's hidden folder in the person's own Google Drive (appDataFolder):
// no server, and other apps cannot read it. The Web client ID comes from Google Cloud Console
// (see README, "Sinkronisasi Google"); it is public by design, not a secret.
const GOOGLE_CLIENT_ID = window.__KARTU_TEST_GOOGLE_ID || '500251344366-ol8od6dfr31o7jviv1rb827ofn23g4di.apps.googleusercontent.com'; // Web client ID (public, not a secret); __KARTU_TEST_GOOGLE_ID is set only by e2e tests
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SYNC_NAME = 'kartu-mandarin-sync.json';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if ([...document.scripts].some((s) => s.src === src)) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src; s.async = true; s.onload = resolve; s.onerror = () => reject(new Error('Tidak dapat memuat layanan Google. Periksa koneksi internet.'));
    document.head.append(s);
  });
}

async function googleToken(interactive) {
  if (gToken && gToken.exp > Date.now() + 60_000) return gToken.token;
  if (!GOOGLE_CLIENT_ID) throw new Error('Sinkronisasi Google belum diatur di aplikasi ini.');
  if (NATIVE) {
    const SL = Plugins.SocialLogin;
    if (!SL) throw new Error('Versi aplikasi ini belum mendukung masuk dengan Google. Pasang APK terbaru.');
    nativeReady = nativeReady || SL.initialize({ google: { webClientId: GOOGLE_CLIENT_ID, mode: 'online' } });
    await nativeReady;
    // After the first sign-in, pick the same account without asking again.
    const quiet = !interactive && S.sync.email ? { style: 'bottom', filterByAuthorizedAccounts: true, autoSelectEnabled: true } : {};
    const res = await SL.login({ provider: 'google', options: { scopes: [DRIVE_SCOPE], ...quiet } });
    const r = res?.result || {};
    if (!r.accessToken?.token) throw new Error('Google tidak memberikan izin Google Drive. Coba masuk lagi.');
    gToken = { token: r.accessToken.token, exp: Date.now() + 50 * 60_000 };
    if (r.profile?.email) S.sync.email = r.profile.email;
    return gToken.token;
  }
  if (!interactive) return null; // the browser opens Google's window only after a tap
  await loadScript('https://accounts.google.com/gsi/client');
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_SCOPE,
      prompt: S.sync.email ? '' : 'consent',
      login_hint: S.sync.email || undefined,
      callback: (r) => {
        if (r.error) { reject(new Error('Izin Google Drive tidak diberikan.')); return; }
        keepToken({ token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 });
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'Jendela masuk Google ditutup.' : e?.type === 'popup_failed_to_open' ? 'Jendela masuk Google diblokir oleh peramban. Izinkan pop-up untuk situs ini.' : 'Gagal masuk ke Google.')),
    });
    client.requestAccessToken();
  });
}

async function drive(path, token, { method = 'GET', body, type, upload = false } = {}) {
  const r = await fetch(`https://www.googleapis.com/${upload ? 'upload/' : ''}drive/v3/${path}`, {
    method, body, headers: { Authorization: `Bearer ${token}`, ...(type ? { 'Content-Type': type } : {}) },
  });
  if (r.status === 401) { keepToken(null); throw new Error('Sesi Google telah berakhir. Ketuk Sinkronkan sekarang untuk masuk lagi.'); }
  return r;
}

// Screens that may be drawn again when data from another device arrives. Any other screen stays as it
// is: the merged data goes into the objects it already uses (adopt), so nothing answered there is lost.
const QUIET_VIEWS = ['', 'library', 'settings', 'stats', 'search', 'read', 'word'];
const quietView = () => QUIET_VIEWS.includes(location.hash.replace(/^#\/?/, '').split('/')[0]);

/**
 * The sync files in Drive, oldest first: [{ id, data }]. Usually one; two devices that signed in at the
 * same moment may each have made one. `data` is null for an empty file, left by a first upload that was
 * cut off. Throws when a file cannot be read: uploading then would put this device's copy in its place.
 */
async function syncFiles(token) {
  const refused = (r) => new Error(`Google Drive menolak permintaan (${r.status}).`);
  const q = encodeURIComponent(`name='${SYNC_NAME}'`);
  const found = await drive(`files?spaces=appDataFolder&q=${q}&orderBy=createdTime&fields=files(id,size)`, token);
  if (!found.ok) throw refused(found);
  const out = [];
  for (const { id, size } of (await found.json()).files || []) {
    const r = await drive(`files/${id}?alt=media`, token);
    if (!r.ok) throw refused(r);
    const text = (await r.text()).trim();
    if (!text && Number(size) > 0) throw new Error('Google Drive tidak mengirim isi berkasnya. Coba lagi nanti.');
    let data = null;
    try { data = text && clean(JSON.parse(text)); } catch (e) { /* not JSON */ }
    if (!text || (data?.app === 'kartu-mandarin' && data.decks)) out.push({ id, data: data || null });
    else {
      // Damaged: put aside under another name, so syncing goes on with a new file.
      const aside = await drive(`files/${id}`, token, { method: 'PATCH', type: 'application/json', body: JSON.stringify({ name: `rusak-${SYNC_NAME}` }) });
      if (!aside.ok) throw refused(aside);
    }
  }
  return out;
}
/** Merges the sync files into S. Returns whether that brought anything new. */
function takeRemote(files) {
  const shot = () => JSON.stringify([S.decks, S.reads, S.listens, S.myReads, S.exams, S.mocks, S.grams, S.logsOther]);
  const before = shot();
  SIGS = stamp(S.decks, SIGS);
  for (const f of files) {
    if (!f.data) continue;
    const next = mergeState(S, f.data, S.dev);
    next.decks = adopt(S.decks, next.decks);
    S = next;
  }
  SIGS = stamp(S.decks);
  return shot() !== before;
}

async function syncNow({ interactive = false } = {}) {
  if (syncBusy || !S.sync.on) return false;
  syncBusy = true;
  showSync();
  try {
    const token = await googleToken(interactive);
    if (!token) return false;
    const files = await syncFiles(token);
    const changed = takeRemote(files);
    const body = JSON.stringify(toSyncFile(S, S.dev));
    let id = files[0]?.id;
    if (!id) {
      const r = await drive('files?fields=id', token, { method: 'POST', type: 'application/json', body: JSON.stringify({ name: SYNC_NAME, parents: ['appDataFolder'] }) });
      if (!r.ok) throw new Error(`Google Drive menolak permintaan (${r.status}).`);
      id = (await r.json()).id;
    }
    const up = await drive(`files/${id}?uploadType=media`, token, { method: 'PATCH', upload: true, type: 'application/json', body });
    if (!up.ok) throw new Error(`Gagal mengunggah ke Google Drive (${up.status}).`);
    // What the other files held is in this one now.
    for (const f of files.slice(1)) await drive(`files/${f.id}`, token, { method: 'DELETE' }).catch(() => {});
    if (!S.sync.email) {
      const me = await drive('about?fields=user(emailAddress)', token).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (me?.user?.emailAddress) S.sync.email = me.user.emailAddress;
    }
    Object.assign(S.sync, { last: Date.now(), err: '' });
    saveQuiet();
    if (changed) { wordsChanged(); if (quietView()) redraw(); }
    if (interactive) toast(changed ? 'Sinkronisasi selesai. Data dari perangkat lain sudah digabungkan.' : 'Sinkronisasi selesai.');
    return true;
  } catch (e) {
    // The browser's own words for a lost connection ("Failed to fetch") are in English.
    S.sync.err = e instanceof TypeError ? 'Tidak dapat menghubungi Google Drive. Periksa koneksi internet.' : e.message || 'Sinkronisasi gagal.';
    saveQuiet();
    if (interactive) toast(S.sync.err);
    return false;
  } finally {
    syncBusy = false;
    showSync();
  }
}

/** After changes: sync a little later, once the person is back on a quiet screen. */
function syncSoon(ms = 20_000) {
  if (!S.sync?.on || (!NATIVE && !gToken)) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => { if (quietView()) syncNow(); else syncSoon(10_000); }, ms);
}

function syncStatusText() {
  if (syncBusy) return 'Menyinkronkan…';
  if (S.sync.err) return S.sync.err;
  if (!S.sync.last) return 'Belum pernah disinkronkan.';
  const t = new Date(S.sync.last);
  return `Terakhir disinkronkan ${localDay(t) === localDay() ? 'hari ini' : t.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })} pukul ${t.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}.`;
}
function showSync() {
  const el = document.getElementById('sync-status');
  if (el) { el.textContent = syncStatusText(); el.classList.toggle('bad', Boolean(S.sync.err) && !syncBusy); }
  const b = document.getElementById('sync-now');
  if (b) b.disabled = syncBusy;
}

function syncSettingsHtml() {
  if (!GOOGLE_CLIENT_ID) return '<p class="help">Sinkronisasi dengan akun Google belum diatur di versi aplikasi ini. Sementara itu, pindahkan data dengan Cadangan di bawah.</p>';
  if (!S.sync.on) {
    return `<p class="help">Sinkronkan data belajar lewat Google Drive Anda, di folder khusus aplikasi yang tidak terlihat di Drive.</p>
      <button type="button" class="btn primary" id="sync-in">${icon('google')} Masuk dengan Google</button>`;
  }
  return `<p>Tersambung${S.sync.email ? ` sebagai <b>${esc(S.sync.email)}</b>` : ''}.</p>
    <p class="help" id="sync-status" aria-live="polite">${esc(syncStatusText())}</p>
    <div class="row"><button type="button" class="btn primary" id="sync-now">${icon('review')} Sinkronkan sekarang</button><button type="button" class="btn ghost" id="sync-out">Keluar</button></div>
    ${NATIVE ? '<p class="help">Aplikasi menyinkronkan data secara otomatis saat dibuka dan setelah Anda belajar.</p>' : '<p class="help">Di peramban, izin dari Google berlaku sekitar satu jam. Selama itu, data disinkronkan otomatis, juga saat situs dibuka kembali. Setelahnya, ketuk Sinkronkan sekarang sekali untuk memperpanjangnya.</p>'}`;
}

function bindSyncSettings(rerender) {
  $('#sync-in')?.addEventListener('click', async () => {
    S.sync = { ...S.sync, on: true, err: '' };
    const ok = await syncNow({ interactive: true });
    if (!ok && !S.sync.last) { S.sync.on = false; saveQuiet(); }
    rerender();
  });
  $('#sync-now')?.addEventListener('click', async () => { await syncNow({ interactive: true }); rerender(); });
  $('#sync-out')?.addEventListener('click', async () => {
    if (!(await ask('Keluar dari akun Google? Data di perangkat ini dan di Google Drive tetap tersimpan, tetapi tidak lagi disinkronkan.', 'Keluar'))) return;
    if (NATIVE) await Plugins.SocialLogin?.logout({ provider: 'google' }).catch(() => {});
    if (!NATIVE && gToken) window.google?.accounts?.oauth2?.revoke?.(gToken.token, () => {});
    keepToken(null);
    S.sync = { on: false };
    saveQuiet();
    rerender();
  });
}

/* ---------- newer APK (Android) ---------- */

// What GitHub last said, for this install only: { at, version, url, size, seen }. Kept apart from S,
// so it is neither synced nor backed up. The web version needs none of this: it updates itself.
const UPD_KEY = 'kartu-mandarin.update';
let appVersion = null; // versionName of the installed APK (App.getInfo)
let updBusy = null;
function updGet() { try { return JSON.parse(localStorage.getItem(UPD_KEY) || 'null') || {}; } catch (e) { return {}; } }
function updPut(u) { try { localStorage.setItem(UPD_KEY, JSON.stringify(u)); } catch (e) { /* asked again next time */ } }
/** The newer release this install can update to, or null. */
function updateReady() {
  const u = updGet();
  return u.url && newer(u.version, appVersion) ? u : null;
}
/**
 * Asks GitHub for the newest release: at most every few hours (lib/update.js), or now with `force`
 * (the Periksa button). Resolves to the newer release or null; rejects when GitHub cannot be reached.
 */
async function checkUpdate(force = false) {
  if (!NATIVE) return null;
  appVersion ||= (await Promise.resolve(Plugins.App?.getInfo?.()).catch(() => null))?.version || null;
  if (!isRelease(appVersion)) return null;
  if (!force && !checkDue(appVersion, updGet().at)) return updateReady();
  updBusy ||= (async () => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 10_000);
    try {
      const res = await fetch(RELEASES, { signal: stop.signal, cache: 'no-store' });
      const got = res.ok ? fromRelease(await res.json()) : null;
      updPut({ ...updGet(), ...got, at: Date.now() });
      if (!res.ok) throw Object.assign(new Error(`GitHub ${res.status}`), { http: res.status }); // e.g. its hourly limit
      return updateReady();
    } finally { clearTimeout(timer); }
  })().finally(() => { updBusy = null; });
  return updBusy;
}
/** Beranda: a notice under the chapter while a newer APK waits, until it is closed for that version. */
function showUpdCard() {
  const u = updateReady();
  const card = $('#pathcard');
  if (!u || u.seen === u.version || !card || $('#upd')) return;
  const mb = u.size ? ` · ${Math.max(1, Math.round(u.size / 1e6))} MB` : '';
  card.insertAdjacentHTML('afterend', `<div class="updcard" id="upd"><span class="txt"><b>Versi baru tersedia</b><small>${esc(u.version)}${mb}</small></span>
    <a class="btn sm" href="${esc(u.url)}" target="_blank" rel="noopener">Perbarui</a>
    <button type="button" class="icon plain" id="upd-x" aria-label="Tutup pemberitahuan">${icon('x')}</button></div>`);
  $('#upd-x').addEventListener('click', () => { updPut({ ...updGet(), seen: u.version }); $('#upd')?.remove(); });
}
/* ---------- the web version in Safari (iPhone, iPad) ---------- */

// Safari deletes the data of a site after seven days of use without a visit to it, but not that of a site on
// the Home Screen. Installed there the app starts empty, so whoever has studied already saves a backup first.
const IOS_KEY = 'kartu-mandarin.ios'; // set once the notice was closed; for this device only
const iosTab = () => !NATIVE && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
  && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
function showIosCard() {
  const card = $('#pathcard');
  if (!card || !iosTab() || localStorage.getItem(IOS_KEY)) return;
  card.insertAdjacentHTML('afterend', `<div class="updcard" id="ios"><span class="txt"><b>Pasang di Layar Utama</b><small>Safari dapat menghapus data situs yang 7 hari tidak dibuka. Buka menu Bagikan, lalu pilih Tambah ke Layar Utama.${Object.keys(S.log || {}).length ? ' Kemajuan di sini tidak ikut pindah: <a href="#settings">simpan cadangan</a> dulu, lalu pulihkan di sana.' : ''}</small></span>
    <button type="button" class="icon plain" id="ios-x" aria-label="Tutup pemberitahuan">${icon('x')}</button></div>`);
  $('#ios-x').addEventListener('click', () => { try { localStorage.setItem(IOS_KEY, '1'); } catch (e) { /* shown again next time */ } $('#ios')?.remove(); });
}
/** Pengaturan → Tentang → Versi: the newer APK to install, or a button to look for one. */
function drawUpdRow(note = '') {
  const act = $('#upd-act');
  const state = $('#upd-state');
  if (!act || !state || !isRelease(appVersion)) return;
  const u = updateReady();
  state.textContent = u ? `Versi ${u.version} tersedia` : note;
  state.hidden = !state.textContent;
  act.innerHTML = u ? `<a class="btn sm" href="${esc(u.url)}" target="_blank" rel="noopener">Perbarui</a>` : '<button type="button" class="btn sm" id="upd-check">Periksa</button>';
  const b = $('#upd-check');
  b?.addEventListener('click', async () => {
    b.disabled = true;
    b.textContent = 'Memeriksa…';
    let msg = '';
    try { if (!(await checkUpdate(true))) msg = 'Sudah versi terbaru'; } catch (e) { msg = e?.http ? 'Tidak bisa memeriksa sekarang. Coba lagi nanti.' : 'Tidak bisa memeriksa. Periksa koneksi internet.'; }
    drawUpdRow(msg);
  });
}

// "2.0.1 · 21 Des 2026 · dd99539" in the app, "2.0 (web) · 21 Des 2026 · dd99539" on the web.
function verText(apk = '') {
  const when = BUILD?.date ? new Date(`${BUILD.date}T12:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const parts = [apk || (NATIVE || !BUILD ? '' : `${BUILD.series} (web)`), when, BUILD?.commit || ''].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Versi pengembangan';
}

/** Pengaturan → Suara perangkat: the Mandarin voices of this device; picking one plays it. */
async function drawVoices() {
  const list = await deviceVoices();
  const box = $('#dev-voice');
  if (!box) return;
  // With one voice there is nothing to choose: it is the phone's own choice too.
  const few = list.length < 2;
  box.hidden = few && !NATIVE;
  box.querySelector('.picks').hidden = few;
  box.querySelector('p').hidden = !few;
  box.querySelector('p').textContent = list.length ? 'Ponsel ini hanya punya satu suara Mandarin. Untuk menambah, pilih mesin suara Google di setelan suara ponsel.' : 'Ponsel ini belum punya suara Mandarin. Pilih mesin suara Google di setelan suara ponsel.';
  const now = !few && list.find((v) => v.id === chosenVoice());
  const own = NATIVE ? { id: '', name: 'Bawaan ponsel' } : { id: '', name: 'Otomatis', note: list[0]?.name };
  box.querySelector('summary small').textContent = (now || own).name;
  const html = (few ? [] : [own, ...list]).map((v) => `<li><label><input type="radio" name="devVoice" value="${esc(v.id)}"><span>${esc(v.name)}${v.net || v.note ? `<small>${v.net ? 'Perlu internet' : esc(v.note)}</small>` : ''}</span></label></li>`).join('');
  const ul = box.querySelector('ul');
  if (ul.dataset.html !== html) { ul.dataset.html = html; ul.innerHTML = html; } // kept as it is while nothing changed: the keyboard is in it
  ul.querySelectorAll('input').forEach((el) => { el.checked = el.value === (now?.id || ''); });
}

function settingsView() {
  const s = S.set;
  // Android-style list: a section title, then one surface of rows (text on the left, control on the right).
  const tog = (id, on, title, desc = '') => `<label class="set-row" for="${id}"><span class="txt"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</span><input type="checkbox" class="tg" id="${id}" ${on ? 'checked' : ''}></label>`;
  const seg = (id, cur, title, opts, desc = '') => `<div class="set-row stack"><span class="txt"><b id="${id}-l">${title}</b>${desc ? `<small>${desc}</small>` : ''}</span>
    <div class="seg" id="${id}" role="radiogroup" aria-labelledby="${id}-l">${opts.map(([v, t]) => `<label><input type="radio" name="${id}" value="${v}" ${String(cur) === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>`;
  const step = (id, val, title, desc, min, max, by) => `<div class="set-row"><span class="txt"><b id="${id}-l">${title}</b><small>${desc}</small></span>
    <span class="stepper"><button type="button" data-step="${id}" data-by="${-by}" aria-label="Kurangi">−</button><input type="number" inputmode="numeric" id="${id}" min="${min}" max="${max}" value="${val}" aria-labelledby="${id}-l"><button type="button" data-step="${id}" data-by="${by}" aria-label="Tambah">+</button></span></div>`;
  // Each group has an icon beside its title, so the page can be scanned (as in Android's own Settings).
  const GROUP_ICON = { Belajar: 'cards', Suara: 'sound', Tampilan: 'palette', 'Pengingat harian': 'bell', 'Sinkronisasi akun Google': 'cloud', Cadangan: 'save', Tentang: 'info' };
  const group = (title, rows) => `<section class="set-sec"><h2 class="set-h">${GROUP_ICON[title] ? icon(GROUP_ICON[title]) : ''}${title}</h2><div class="set-group">${rows}</div></section>`;
  const frontHelp = (v) => (v === 'm' ? 'Lihat arti, ingat hanzinya.' : 'Lihat hanzi, ingat artinya.');
  // The help under a choice explains the option that is picked, so it stays short.
  const sentHelp = (v) => (v === 'rec' ? 'Untuk Dikte, Susun kalimat, dan Bacaan. Rekaman disambung per kata, jadi bisa terdengar terputus.' : 'Untuk Dikte, Susun kalimat, dan Bacaan.');
  const scriptHelp = (v) => (v === 'trad' ? 'Tradisional (Taiwan, Hong Kong): <span class="hz" lang="zh-Hant">書 學習</span>. Latihan menulis dan Simulasi HSK tetap memakai hanzi sederhana.' : 'Sederhana (Tiongkok daratan, ujian HSK): <span class="hz">书 学习</span>. Tradisional dipakai di Taiwan dan Hong Kong.');
  app.innerHTML = `${top('Pengaturan')}<div class="page set-page">
    ${group('Belajar', `
      ${seg('front', s.front === 'm' ? 'm' : 'h', 'Sisi depan kartu', [['h', 'Hanzi'], ['m', 'Arti']], frontHelp(s.front))}
      ${tog('showPy', s.showPy, 'Pinyin di sisi depan', 'Tampilkan pinyin sebelum kartu dibalik.')}
      ${tog('autoSay', s.autoSay, 'Bacakan otomatis', 'Hanzi langsung dibacakan di mode Kartu.')}
      ${tog('strict', s.strict, 'Nada harus benar', 'Saat menulis pinyin, nada yang salah dihitung salah. Tulis <code>ma3</code> atau <code>mǎ</code>.')}
      ${step('newLimit', s.newLimit, 'Kartu baru per sesi', 'Jumlah kata baru paling banyak di setiap sesi Ulasan.', 0, 200, 5)}
      ${step('goal', s.goal ?? 20, 'Target harian', 'Jumlah jawaban per hari (0 = tanpa target).', 0, 500, 5)}`)}
    ${group('Suara', `
      ${seg('voice', s.voice === 'tts' ? 'tts' : 'rec', 'Suara kata', [['rec', 'Rekaman asli'], ['tts', 'Suara perangkat']], 'Rekaman penutur asli mengikuti pinyin kartu.')}
      ${seg('sentVoice', s.sentVoice === 'rec' ? 'rec' : 'tts', 'Suara kalimat', [['tts', 'Suara perangkat'], ['rec', 'Rekaman (percobaan)']], sentHelp(s.sentVoice))}
      <details class="set-row" id="dev-voice" ${NATIVE ? '' : 'hidden'}><summary><span class="txt"><b>Suara perangkat</b><small></small></span></summary>
        <p class="muted" hidden></p><div class="picks" role="radiogroup" aria-label="Suara perangkat"><ul></ul></div>${NATIVE ? '<button type="button" class="btn" id="tts-set">Setelan suara ponsel</button>' : ''}</details>
      ${seg('rate', String(s.rate), 'Kecepatan', [['0.6', 'Lambat'], ['0.8', 'Sedang'], ['1', 'Normal']])}
      <div class="set-row"><span class="txt"><b>Uji suara</b><small class="hz">你好 · nǐ hǎo</small></span><button type="button" class="btn" id="test-voice">${icon('sound')} Putar</button></div>`)}
    ${group('Tampilan', `
      ${seg('theme', s.theme || 'auto', 'Tema', [['auto', 'Ikuti sistem'], ['light', 'Terang'], ['dark', 'Gelap']])}
      ${seg('look', s.look === 'pixel' ? 'pixel' : 'biasa', 'Gaya', [['biasa', 'Biasa'], ['pixel', 'RPG pixel']])}
      ${tog('maskot', s.maskot !== false, 'Maskot Hong Hong', 'Panda merah yang menemani belajar.')}
      ${tog('toneColor', s.toneColor, 'Warna nada', 'Warnai hanzi dan pinyin menurut nada.')}
      <div class="set-row tone-sample keep-tone" aria-label="Contoh warna nada 1 sampai netral"><span class="t1">mā</span><span class="t2">má</span><span class="t3">mǎ</span><span class="t4">mà</span><span class="t5">ma</span></div>
      ${seg('script', tradOn() ? 'trad' : 'simp', 'Bentuk hanzi', [['simp', 'Sederhana'], ['trad', 'Tradisional']], scriptHelp(tradOn() ? 'trad' : 'simp'))}`)}
    ${NATIVE ? group('Pengingat harian', `
      ${tog('remind', s.remind, 'Notifikasi harian', 'Menyebutkan jumlah kartu yang perlu diulas. Tidak dikirim jika tidak ada kartu.')}
      <label class="set-row" for="remindAt"><span class="txt"><b>Jam pengingat</b></span><input type="time" id="remindAt" value="${esc(s.remindAt || '19:00')}"></label>`) : ''}
    ${group('Sinkronisasi akun Google', `<div class="set-row block" id="sync-box">${syncSettingsHtml()}</div>`)}
    ${group('Cadangan', `
      <div class="set-row block"><p class="help">${S.sync.on ? 'Cadangan berupa file yang Anda simpan sendiri, terpisah dari sinkronisasi Google.' : 'Data hanya tersimpan di perangkat ini. Simpan cadangan sebelum berganti ponsel atau menghapus data aplikasi.'}</p>
      <div class="row"><button type="button" class="btn" id="dl">Simpan cadangan</button>
        <label class="btn" for="file">Pulihkan dari file</label><input type="file" id="file" ${NATIVE ? '' : 'accept=".json,application/json,text/plain"'} hidden></div></div>
      <details class="set-row"><summary>Cara lain: salin dan tempel teks</summary><p class="help">Untuk memindahkan data lewat aplikasi catatan atau chat.</p><button type="button" class="btn" id="backup">Salin cadangan sebagai teks</button><textarea id="paste" placeholder="Tempel isi cadangan di sini untuk memulihkan" style="margin-top:8px"></textarea><button type="button" class="btn" id="restore" style="margin-top:8px">Pulihkan dari teks</button></details>`)}
    ${group('Tentang', `<div class="set-row"><img src="icons/icon-192.png" width="48" height="48" alt=""><span class="txt"><b>Xiaoka <span class="hz" lang="zh-CN">小卡</span></b><small>${S.decks.length} set, ${allCards().length} kartu · rekor beruntun ${esc(S.streak.best || 0)} hari</small></span></div>
      ${!NATIVE && GOATCOUNTER ? tog('stats', s.stats !== false, 'Hitung kunjungan (anonim)', 'Satu hitungan setiap web dibuka, lewat GoatCounter: tanpa cookie, tanpa akun, tanpa isi kartu atau kata yang dicari. Hanya jumlah, situs asal, negara, dan jenis perangkat.') : ''}
      <a class="set-row" href="https://github.com/joseyap124/Kartu-Mandarin" target="_blank" rel="noopener"><span class="txt"><b>Kode sumber</b><small>github.com/joseyap124/Kartu-Mandarin</small></span>${icon('right')}</a>
      <details class="set-row"><summary>Sumber gambar, suara, dan data</summary><p class="help">Gambar kata: Fluent Emoji (Microsoft, MIT). Rekaman kata: Yue Tan (Shtooka), dan suku kata: Chen Wang, dari audio-cmn (CC BY-SA). Suara dialog, bacaan, dan 113 kata: dibuat dengan Qwen3-TTS (Apache 2.0). Goresan hanzi: Make Me A Hanzi (Arphic Public License) dan Hanzi Writer (MIT). Kamus: CC-CIDICT dan CC-CEDICT (CC BY-SA 4.0). Huruf: Noto Sans, Noto Sans SC, dan Jersey 10 (OFL). Lisensi lengkapnya ada di kode sumber.</p></details>
      <div class="set-row"><span class="txt"><b>Versi</b><small id="ver">${verText()}</small><small id="upd-state" aria-live="polite" hidden></small></span><span id="upd-act"></span></div>`)}
  </div>`;
  if (NATIVE) Plugins.App?.getInfo?.().then((i) => { const el = $('#ver'); if (el && i?.version) { appVersion = i.version; el.textContent = verText(i.version); drawUpdRow(); } }).catch(() => {});
  document.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
    const el = $(`#${b.dataset.step}`);
    el.value = Math.max(Number(el.min), Math.min(Number(el.max), (Number(el.value) || 0) + Number(b.dataset.by)));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }));
  $('#front').addEventListener('change', (e) => { $('#front').closest('.set-row').querySelector('small').textContent = frontHelp(e.target.value); });
  $('#sentVoice').addEventListener('change', (e) => { $('#sentVoice').closest('.set-row').querySelector('small').textContent = sentHelp(e.target.value); });
  $('#script').addEventListener('change', (e) => { $('#script').closest('.set-row').querySelector('small').innerHTML = scriptHelp(e.target.value); });
  bindSyncSettings(settingsView);
  const bind = (id, fn) => $(`#${id}`).addEventListener('change', (e) => { fn(e.target); save(); });
  bind('voice', (el) => { s.voice = el.value; });
  bind('sentVoice', (el) => { s.sentVoice = el.value; });
  bind('strict', (el) => { s.strict = el.checked; });
  bind('showPy', (el) => { s.showPy = el.checked; });
  bind('autoSay', (el) => { s.autoSay = el.checked; });
  bind('maskot', (el) => { s.maskot = el.checked; });
  bind('toneColor', (el) => { s.toneColor = el.checked; applyTheme(); });
  if ($('#stats')) bind('stats', (el) => { s.stats = el.checked; });

  $('#remind')?.addEventListener('change', async (e) => {
    if (e.target.checked) {
      const perm = await NOTIF()?.requestPermissions?.().catch(() => null);
      if (perm && perm.display !== 'granted') { e.target.checked = false; toast('Izin notifikasi ditolak. Aktifkan melalui Setelan Android → Aplikasi → Xiaoka → Notifikasi.'); return; }
    }
    s.remind = e.target.checked; save(); scheduleReminders();
    toast(s.remind ? `Pengingat aktif setiap pukul ${s.remindAt || '19:00'}.` : 'Pengingat dinonaktifkan.');
  });
  $('#remindAt')?.addEventListener('change', (e) => { s.remindAt = e.target.value || '19:00'; save(); scheduleReminders(); });
  bind('front', (el) => { s.front = el.value; });
  bind('newLimit', (el) => { s.newLimit = Math.max(0, Math.min(200, Math.round(Number(el.value) || 0))); el.value = s.newLimit; });
  bind('goal', (el) => { s.goal = Math.max(0, Math.min(500, Math.round(Number(el.value) || 0))); el.value = s.goal; });
  bind('rate', (el) => { s.rate = Number(el.value); });
  bind('theme', (el) => { s.theme = el.value; applyTheme(); });
  // The other look: everything on the screen is drawn anew, and the choice keeps the keyboard.
  $('#look').addEventListener('change', (e) => { s.look = e.target.value; save(); applyTheme(); redraw(); newMate(); $('#look input:checked')?.focus({ preventScroll: true }); });
  bind('script', (el) => { s.script = el.value; applyScript(); if (tradOn()) loadTrad(); });
  $('#test-voice').addEventListener('click', () => say('你好', 'nǐ hǎo'));
  drawVoices();
  $('#dev-voice ul').addEventListener('change', (e) => {
    try { if (e.target.value) localStorage.setItem(VOICE_KEY, e.target.value); else localStorage.removeItem(VOICE_KEY); } catch (x) { /* storage full: stays as it was */ }
    drawVoices();
    speak('你好，很高兴认识你。');
  });
  $('#tts-set')?.addEventListener('click', () => Promise.resolve(Plugins.KartuVoice?.settings()).catch(() => toast('Buka Setelan ponsel, lalu cari “Text-to-speech”.')));
  $('#backup').addEventListener('click', () => {
    const text = makeBackup(S);
    // Android drops a clipboard text of about a megabyte (two bytes per letter) without telling the page.
    if (NATIVE && text.length > 400_000) { toast('Data terlalu besar untuk disalin. Pakai tombol Simpan cadangan.'); return; }
    copy(text, 'Cadangan berhasil disalin. Simpan di aplikasi catatan atau kirimkan ke surel Anda sendiri.');
  });
  $('#dl').addEventListener('click', async () => {
    const name = `xiaoka-cadangan-${localDay()}.json`;
    const text = makeBackup(S);
    if (NATIVE) {
      // The KartuFile plugin lets the person choose where the file goes (Unduhan, Drive, …).
      try { if ((await Plugins.KartuFile.save({ name, text })).saved) toast('Cadangan tersimpan.'); } catch (e) { toast('Cadangan gagal disimpan. Coba pilih tempat lain.'); }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  const restore = async (text) => {
    let b;
    try { b = readBackup(text); } catch (e) { toast(e.message); return; }
    if (!b.decks.length) { toast('Cadangan ini tidak berisi set.'); return; }
    const at = new Date(b.saved);
    const when = Number.isNaN(at.getTime()) ? '' : ` tanggal ${at.toLocaleDateString('id-ID', { dateStyle: 'long' })}`;
    if (!(await ask(`Ganti semua data dengan cadangan${when} (${b.decks.length} set)? Data yang ada sekarang akan hilang.`, 'Pulihkan'))) return;
    const before = S;
    S = restored(S, b, { win: S.sync.on });
    if (!saveQuiet()) { S = before; return; }
    SIGS = stamp(S.decks);
    syncSoon();
    applyTheme(); applyScript();
    if (tradOn()) loadTrad();
    wordsChanged();
    scheduleReminders();
    toast(`${b.decks.length} set berhasil dipulihkan.`);
    location.replace('#');
  };
  $('#file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) restore(await f.text()); e.target.value = ''; });
  $('#restore').addEventListener('click', () => restore($('#paste').value));
}

const darkNow = () => S.set.theme === 'dark' || (S.set.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
let darkWas = null;
function applyTheme() {
  const t = S.set.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  if (S.set.look === 'pixel') { document.documentElement.dataset.look = 'pixel'; watchDots(); } else delete document.documentElement.dataset.look;
  document.documentElement.classList.toggle('no-tone', S.set.toneColor === false);
  paintBars();
  if (pixelOn() && routeName === 'bab' && darkWas !== darkNow()) redraw(); // the land of the map lies in the evening then
  darkWas = darkNow();
  // Android: the colour behind the page, which is seen while the app opens.
  if (NATIVE) Plugins.KartuScreen?.theme?.({ theme: t || 'auto' }).catch?.(() => {});
}
let barsWere = '';
/** The colour behind the status icons: that of the stage at the top of a menu, else that of the page. Android: with icons that are seen on it. */
function paintBars() {
  // In the pixel look a dark strip lies there on every screen.
  const pixel = pixelOn(); const podium = pixel || $('.top.podium'); const dark = darkNow();
  document.querySelector('meta[name=theme-color]').content = pixel ? (dark ? '#0e070b' : '#2a1a24') : podium ? podium.style.getPropertyValue('--podium') : dark ? '#100c0b' : '#f7f5f3';
  const style = dark ? 'DARK' : 'LIGHT'; const want = `${style}${podium && !dark ? ' podium' : ''}`; // DARK: light icons
  if (!NATIVE || want === barsWere) return;
  barsWere = want;
  Plugins.SystemBars?.setStyle?.({ style }).catch?.(() => {});
  if (podium && !dark) Plugins.SystemBars?.setStyle?.({ style: 'DARK', bar: 'StatusBar' }).catch?.(() => {});
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

/* ---------- start ---------- */

applyTheme();
// Sentences drawn before the dictionary arrived become tappable in place, without redrawing the screen.
dictReady = loadDict();
applyScript();
if (tradOn()) loadTrad();
dictReady.then(() => $$('[data-ex]').forEach((el) => { el.outerHTML = tapWords(el.dataset.ex); }));
watchSound(app);
watchStage(app, { route: () => routeName, wanted: mascotOn, praised: (run) => { const p = praise(run); return p ? `<b class="hz" lang="zh-CN">${esc(zh(p.zh, p.py))}</b><small>${esc(p.py)} · ${run} benar beruntun</small>` : ''; } });
// The first screen is drawn once and whole: it waits a moment for the lessons of the card on Beranda, the readings of a word, and the traditional hanzi.
const firstNeeds = [tradOn() && loadTrad(), !S.welcome && location.hash.length < 2 && cardLevel() && loadLessons(cardLevel()), location.hash.startsWith('#word/') && dictReady].filter(Boolean);
const soon = (what, ms) => Promise.race([what, new Promise((ok) => setTimeout(ok, ms))]).catch(() => {});
let intro = null; // the moving start of the app, when there is one (lib/opening.js)
const firstScreen = async () => {
  started = true;
  if (routeName === null) route(true);
  const P = NATIVE ? Plugins.KartuScreen : null;
  if (!opens()) shut();
  if (!P?.ready && !opens()) return;
  void app.offsetWidth; // asks for the fonts of what was drawn
  // Android has played the beginning itself, in its start screen: `at` says how much of it, and where.
  const [at] = await Promise.all([opens() ? soon(P?.start?.(), 300) : null, soon(document.fonts.ready, 300)]);
  try { intro = opening(app, document.getElementById('tabbar'), at || {}); } catch (e) { document.getAnimations().forEach((a) => a.cancel()); shut(); }
  // It shows its start screen until this one stands, and is gone when ready() answers: nothing empty comes in between.
  if (P?.ready) await soon(P.ready({ plays: Boolean(intro) }), 1200);
  intro?.go();
};
/** The first screen stands and nothing moves on it any more. What could hold up the opening, or draw Beranda again under it, waits for this. */
const stands = (firstNeeds.length ? soon(Promise.all(firstNeeds), opens() ? 800 : 250).then(firstScreen) : firstScreen()).then(() => intro?.over).catch(() => {});
// What the next taps need is loaded while nothing else goes on, so that no screen comes in empty.
if (!navigator.connection?.saveData) {
  const idle = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 200));
  stands.then(() => setTimeout(() => idle(() => loadReadings().then(() => idle(() => { loadGrammar(); if (cardLevel()) loadLessons(cardLevel()).then((all) => idle(() => { loadSwaps(); loadWriting(); if (cardLevel() > 4) loadRoles(); warmSoon(currentChapter(all, pathLog())); })); }))), 700));
}
try { listenBack(); } catch (e) { /* the app works without it */ }
// Android: a newer APK on GitHub shows a notice on Beranda (see checkUpdate).
if (NATIVE) {
  const lookUp = () => checkUpdate().then(() => stands).then(showUpdCard).catch(() => {});
  lookUp();
  try { Promise.resolve(Plugins.App?.addListener?.('resume', () => { lookUp(); phoneVoices = null; drawVoices(); })).catch(() => {}); } catch (e) { /* looked up again at the next start */ }
}
// One anonymous count per visit to the web version (see lib/stats.js); never in the Android app.
try { countVisit({ native: NATIVE, enabled: S.set.stats !== false, dnt: navigator.doNotTrack === '1' || window.globalPrivacyControl === true }); } catch (e) { /* counting must never break the app */ }
takeShared();
stands.then(() => syncDecks());
scheduleReminders();
pushWidget();
document.addEventListener('visibilitychange', () => {
  // Leaving the app from a study screen is common, so what was answered goes up from any screen, as
  // long as Google's permission is still valid: signing in again needs the app on screen.
  if (document.hidden) { guard?.keep?.(); scheduleReminders(); pushWidget(); if (gToken?.exp > Date.now() + 60_000) syncNow(); } else if (S.sync.on && (NATIVE || gToken) && Date.now() - (S.sync.last || 0) > 5 * 60_000 && quietView()) syncNow();
});
// On opening: the app signs in quietly; the browser syncs only while its token from the last tap is valid.
if (S.sync.on && (NATIVE || gToken)) setTimeout(() => stands.then(() => { if (quietView()) syncNow(); }), 1500);
// Browsers load their voices when first asked, and say when they are there.
if (window.speechSynthesis) { window.speechSynthesis.getVoices(); window.speechSynthesis.addEventListener?.('voiceschanged', drawVoices); }
// Web, once something was studied: asks the browser not to clear the data by itself when space runs low.
// Not in Firefox, which would show a question for it.
if (!NATIVE && Object.keys(S.log || {}).length && !/Firefox/.test(navigator.userAgent)) {
  try { navigator.storage?.persist?.().catch(() => {}); } catch (e) { /* as before */ }
}
if (!NATIVE && 'serviceWorker' in navigator && (location.protocol === 'https:' || window.__KARTU_TEST_SW)) navigator.serviceWorker.register('sw.js').catch(() => {});
