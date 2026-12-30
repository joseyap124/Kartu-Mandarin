// The screens of a lesson that are more than a question with four answers: a scene that people talk in, one that is
// only heard, new words as a stack of cards, a word to find among pictures, words to match, a sentence whose parts are changed, and a role to play.
// Each is SCREEN.name(q, x) in app.js: it draws itself in #stage, tells what was answered (x.mark, or x.tell when there
// are several answers in it) and goes on with x.next(). What it needs of the app comes in `h`.
import { calm, move, OUT, pop, shake, SPRING, unfold } from './motion.js';
import { isSmall, person } from './people.js';
import { picture, pictureOf, place } from './places.js';

const hanzi = (s) => (s.match(/\p{Script=Han}/gu) || []).length;
/** The small round picture of who says something. */
export const face = (who, voice) => `<span class="face0" aria-hidden="true">${person(who, { voice, portrait: true })}</span>`;

export function screens(h) {
  const { $, $$, esc, zh, hz, icon } = h;
  const stage = () => $('#stage');
  const sentence = (words, opt = {}) => `<span class="rtext hz" lang="zh-CN">${h.readWords(words, { showPy: true, tint: true, ...opt })}</span>`;
  /** A sentence inside a button: its words are not to be tapped one by one. */
  const still = (words) => sentence(words).replace(/<button type="button" class="w"[^>]*>/g, '<span class="w0">').replace(/<\/button>/g, '</span>');
  const pic = (c) => picture(pictureOf(c.h)) || h.cardImg(c);
  document.addEventListener('kartu:said', () => document.querySelectorAll('.l-cast.speaking').forEach((el) => el.classList.remove('speaking')));

  /* ---------- the scene ---------- */

  const scene = (spec, title) => `<div class="l-scene"><div class="l-set">${place(spec)}<div class="l-cast left"></div><div class="l-cast right"></div><div class="l-say"></div>${title}</div><div class="l-foot"></div></div><div id="fb" aria-live="polite"></div>`;
  const titleCard = (kick, title, text, han = '') => `<div class="l-title"><small>${kick}</small><h2>${esc(title)}</h2>${han ? `<p class="hz" lang="zh-CN">${esc(zh(han))}</p>` : ''}<p>${esc(text)}</p></div>`;
  /** The people keep below what is said: on a small screen they get smaller, and step aside when there is no room at all. */
  function fitCast() {
    const set = $('.l-set'); const low = $('.l-bub, .l-title');
    if (!set || !low) return;
    const room = set.offsetHeight - low.offsetTop - low.offsetHeight - 6;
    $$('.l-cast').forEach((el) => {
      const size = el.classList.contains('phone') || !el.offsetHeight ? 1 : Math.min(1, room / (el.offsetHeight * 0.93));
      el.style.transform = size < 1 ? `scale(${Math.max(size, 0.3).toFixed(2)})` : '';
      el.style.opacity = size < 0.4 ? '0' : '';
    });
  }
  /** Who stands in the scene. Two at a time: a third one takes the place of who did not speak last. */
  function company(spec, part, lead) {
    const names = [...new Set(part.filter((l) => l.who).map((l) => l.who.hz))];
    const voice = (who) => part.find((l) => l.who?.hz === who)?.voice;
    const far = spec.includes('+telepon'); // the other one is on the telephone
    const on = { left: '', right: '' }; let last = '';
    const first = lead || (names.includes('安妮') ? '安妮' : names[0]);
    const enter = (side, who, delay = 0) => {
      const el = $(`.l-cast.${side}`);
      on[side] = who;
      el.className = `l-cast ${side}${isSmall(who, voice(who)) ? ' small' : ''}${far && who !== first ? ' phone' : ''}`;
      el.innerHTML = person(who, { voice: voice(who), portrait: far && who !== first });
      move(el, [{ transform: `translateX(${side === 'left' ? -70 : 80}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 380, { delay, fill: 'backwards', easing: OUT });
    };
    const sideOf = (who) => {
      const at = Object.keys(on).find((side) => on[side] === who);
      if (at) return at;
      const side = !on.left && who === first ? 'left' : !on.right ? 'right' : !on.left ? 'left' : on.right === last ? 'left' : 'right';
      enter(side, who);
      return side;
    };
    if (names.length) { enter('left', first, 60); const other = names.find((n) => n !== first); if (other) enter('right', other, 220); }
    /** The one who says line `l` is there, and their mouth moves. */
    const talk = (l) => {
      const side = l.who ? sideOf(l.who.hz) : '';
      last = l.who?.hz || last;
      $$('.l-cast').forEach((el) => el.classList.toggle('speaking', el.classList.contains(side)));
      return side;
    };
    return {
      talk,
      /** Someone says a line: their bubble, their voice, and their mouth moves. */
      speak(l) {
        const side = talk(l);
        const name = l.who ? l.who.name.charAt(0).toUpperCase() + l.who.name.slice(1) : '';
        $('.l-say').innerHTML = `<div class="l-bub ${side}${hanzi(l.zh) > 20 ? ' long' : ''}">${name ? `<b class="l-by">${esc(name)}</b>` : ''}<div class="l-txt">${sentence(l.words)}<p class="rtr">${esc(l.tr)}</p></div>${h.sentBtn(l)}</div>`;
        move($('.l-bub'), [{ transform: 'scale(.86) translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, { easing: SPRING });
        if (/[！!]$/.test(l.zh) && side) move($(`.l-cast.${side} .who`), [{ transform: 'none' }, { transform: 'translateY(-10px)' }, { transform: 'none' }], 260, { easing: 'ease-in-out' });
        h.saySentence(l.zh, l.words, 0, l.voice);
      },
      glad() { $$('.l-cast').forEach((el) => { el.classList.add('happy'); setTimeout(() => el.classList.remove('happy'), 1400); }); },
    };
  }
  /** The bottom of a scene: the switches and the button that goes on. */
  function foot(label, go) {
    $('.l-foot').innerHTML = `<div class="row">${h.lessonChip('readPy', 'Pinyin')}${h.lessonChip('babTr', 'Arti')}<button type="button" class="btn primary grow" id="cont">${label}</button></div>`;
    h.bindLessonChips();
    $('#cont').addEventListener('click', go);
    $('#cont').focus({ preventScroll: true });
    fitCast();
  }
  /** Something to choose from comes up at the bottom of the scene; the people make room for it. */
  function panel(html) {
    $('.l-foot').innerHTML = html;
    fitCast();
    move($('.l-foot'), [{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 220, { easing: SPRING });
  }

  /* ---------- cards ---------- */

  /** Where the new word was said: its line, when that is short, else the example of its card. */
  function whence(c, x) {
    const l = x.lines.find((s) => s.words.some(([w]) => w === c.h) && hanzi(s.zh) <= 18);
    if (l) return `<div class="l-from">${l.who ? face(l.who.hz, l.voice) : ''}<div>${still(l.words)}<p class="rtr">${esc(l.tr)}</p></div></div>`;
    return h.EX_HANZI.test(c.ex || '') ? `<div class="l-from ex"><div>${h.exHtml(c.ex).replace(/<button type="button" class="w"[^>]*>/g, '<span class="w0">').replace(/<\/button>/g, '</span>')}</div></div>` : '';
  }

  /** Four answers to a question of the text, mixed; `tell(ok)` once one was chosen. */
  const answers = (q) => { const order = h.shuffle(q.o.map((_, k) => k)); return `<div class="opts ${q.o.some((o) => o.length > 22) ? 'one' : 'two'}">${order.map((k, i) => `<button type="button" class="opt" data-k="${k}"><kbd>${i + 1}</kbd><span>${esc(q.o[k])}</span></button>`).join('')}</div>`; };
  function answered(q, tell) {
    let done = false;
    $$('.l-foot .opt').forEach((b) => b.addEventListener('click', () => {
      if (done) return;
      done = true;
      $$('.l-foot .opt').forEach((o) => { o.disabled = true; if (Number(o.dataset.k) === q.a) o.classList.add('right'); else if (o === b) o.classList.add('wrong'); });
      tell(Number(b.dataset.k) === q.a);
    }));
  }

  return {
    /** A text is heard from beginning to end, without a word of it on the screen, and with one question `q` to listen for (if it has more than one). */
    telinga({ part, q, about, kick, spec, by }, x) {
      stage().innerHTML = scene(spec, titleCard(kick, about.ti, about.s, about.t));
      h.fit();
      const cast = company(spec, part);
      // Told by nobody in it: those it is about stand there.
      if (!part.some((l) => l.who)) by.slice(0, 2).forEach(([who, voice], k) => { const el = $(`.l-cast.${k ? 'right' : 'left'}`); el.classList.toggle('small', isSmall(who, voice)); el.innerHTML = person(who, { voice }); });
      unfold($('.l-title'), 60);
      if (q) $('.l-set').classList.add('asking');
      $('.l-foot').innerHTML = `<p class="l-ask">${q ? esc(q.q) : 'Dengarkan dulu, tanpa teks'}</p>${q ? answers(q) : ''}
        <div class="row l-hear"><button type="button" class="btn" id="play">${icon('sound')}<span>Ulangi</span></button><i><b></b></i><button type="button" class="btn ${q ? 'ghost' : 'primary'}" id="cont">${q ? 'Lewati' : 'Lanjut'}</button></div>`;
      fitCast();
      const again = $('#play'); let run = 0;
      const far = (k) => { $('.l-hear b').style.transform = `scaleX(${(k / part.length).toFixed(3)})`; };
      const hear = async () => {
        const mine = ++run;
        const over = () => mine !== run || !again.isConnected;
        for (const [k, l] of part.entries()) {
          far(k); x.head(k); cast.talk(l);
          await h.saySentence(l.zh, l.words, 0, l.voice);
          if (over()) return;
          far(k + 1);
          await new Promise((ok) => setTimeout(ok, l.who ? 320 : 220));
          if (over()) return;
        }
      };
      const hush = () => { run++; h.stopSpeech(); };
      again.addEventListener('click', hear);
      // Nobody has to listen right now: without sound the text comes next all the same.
      $('#cont').addEventListener('click', () => { hush(); if (q) x.drop((o) => o.t === 'simak'); x.next(); });
      if (q) answered(q, (ok) => {
        hush(); $('.l-hear').remove();
        x.mark(ok); h.studied(ok ? 1 : 0, 1); h.save();
        if (ok) cast.glad();
        h.verdict(ok, ok ? '' : `<span class="ans">Jawabannya: ${esc(q.o[q.a])}</span>`, x.next, { below: `<div class="l-from">${q.at.who ? face(q.at.who.hz, q.at.voice) : ''}<div>${still(q.at.words)}<p class="rtr">${esc(q.at.tr)}</p></div></div>` });
      });
      hear();
    },

    /** A dialogue as a scene. A question comes right after the line that answers it, which stays to be read once more, without its translation. */
    adegan({ part, qs, spec }, x) {
      stage().innerHTML = scene(spec, '');
      h.fit();
      const cast = company(spec, part);
      const asks = part.map((l) => qs.filter((q) => q.at === l));
      let n = -1;
      const go = () => {
        if (n >= 0 && asks[n].length) { question(asks[n].shift()); return; }
        n++;
        if (n === part.length) { x.next(); return; }
        x.head(n);
        cast.speak(part[n]);
        foot(n === part.length - 1 && !asks[n].length ? 'Lanjut' : 'Berikutnya', go);
      };
      const question = (q) => {
        h.stopSpeech();
        $('.l-set').classList.add('asking');
        panel(`<p class="l-ask">${esc(q.q)}</p>${answers(q)}`);
        answered(q, (ok) => {
          x.tell(ok, 'paham');
          if (ok) cast.glad();
          h.verdict(ok, ok ? '' : `<span class="ans">Jawabannya: ${esc(q.o[q.a])}</span>`, () => { $('.l-set').classList.remove('asking'); go(); });
        });
      };
      go();
    },

    /** New words as a stack: a tap turns a card, a swipe or the button brings the next one. */
    kartu({ list }, x) {
      let i = 0;
      stage().innerHTML = `<div class="q l-cards"><p class="l-hint" id="nth"></p><div class="l-pile"><div class="l-under two"></div><div class="l-under"></div><div class="l-card" tabindex="0" role="button" aria-label="Balik kartu"></div></div>
        <div class="l-tools"><button type="button" class="l-round" id="hear">${icon('sound')}<span>Dengar</span></button>${h.canHear() ? `<button type="button" class="l-round mic" id="mic">${icon('mic')}<span>Tirukan</span></button>` : ''}</div>
        ${h.canHear() ? '' : `<div class="row l-rec" style="justify-content:center"></div>`}<p id="heard" class="heardas" aria-live="polite"></p></div>
        <div id="fb" class="still"><div class="row"><button type="button" class="btn primary grow" id="cont"></button><button type="button" class="btn ghost" id="sure">Sudah tahu</button></div></div>`;
      const card = $('.l-card');
      const show = () => {
        const c = list[i]; const img = pic(c); const size = [...c.h].length;
        $('#nth').textContent = list.length > 1 ? `Kata baru ${i + 1} dari ${list.length}` : 'Kata baru';
        card.classList.remove('over');
        card.innerHTML = `<div class="l-turn"><div class="l-side"><span class="l-big hz n${Math.min(size, 5)}" lang="zh-CN">${hz(c)}</span><span class="l-py">${h.py(c.p)}</span><small>Ketuk untuk melihat artinya</small></div>
          <div class="l-side back" aria-hidden="true">${img || `<span class="l-big hz sm n${Math.min(size, 5)}" lang="zh-CN">${hz(c)}</span>`}<b class="l-mean">${esc(c.m)}</b>${whence(c, x)}</div></div>`;
        const back = $('.l-side.back'); back.classList.toggle('dense', [...back.children].reduce((sum, el) => sum + el.offsetHeight + 8, 28) > back.clientHeight);
        const left = list.length - 1 - i;
        $$('.l-under').forEach((el, k) => { el.hidden = left < 2 - k; });
        $('#cont').textContent = left ? 'Kata berikutnya' : 'Lanjut';
        $('#heard').textContent = ''; $('#heard').classList.remove('ok');
        const rec = $('.l-rec'); if (rec) rec.innerHTML = h.recBtns(c.h, c.p);
        h.say(c.h, c.p);
      };
      const turn = () => { const over = card.classList.toggle('over'); card.querySelector('.back').setAttribute('aria-hidden', String(!over)); card.querySelector('.l-side').setAttribute('aria-hidden', String(over)); };
      const next = () => {
        i++;
        if (i >= list.length) { x.next(); return; }
        h.stopSpeech(); show();
        move(card, [{ transform: 'scale(.94) translateY(14px)' }, { transform: 'none' }], 180, { easing: OUT });
      };
      /** The card on top flies off to one side: a picture of it, so that the next one is there at once. */
      const fly = (right, ms = 200) => {
        if (!calm()) {
          const gone = card.cloneNode(true); gone.classList.add('gone'); gone.setAttribute('aria-hidden', 'true');
          $('.l-pile').append(gone);
          move(gone, [{ transform: card.style.transform || 'none', opacity: 1 }, { transform: `translateX(${right ? 125 : -125}%) rotate(${right ? 14 : -14}deg)`, opacity: 0.2 }], ms, { easing: 'ease-in', fill: 'forwards' }).then(() => gone.remove());
        }
        card.style.transform = '';
        next();
        return true;
      };
      h.swipe(card, { drag() {}, go: fly });
      card.addEventListener('click', turn);
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); turn(); } });
      $('#hear').addEventListener('click', () => h.say(list[i].h, list[i].p));
      const said = (c) => [[c.h, c.p]];
      $('#mic')?.addEventListener('click', () => { const c = list[i]; h.listenFor($('#mic'), said(c), (best) => { if (c !== list[i] || !$('#heard')) return; const ok = best.every(Boolean); $('#heard').innerHTML = ok ? `${icon('check')} Terdengar jelas.` : `Belum terdengar sebagai <span class="hz" lang="zh-CN">${esc(zh(c.h, c.p))}</span>. Coba lagi.`; $('#heard').classList.toggle('ok', ok); }); });
      $('#cont').addEventListener('click', () => fly(false));
      // Known already: it is not asked now, only matched at the end with the others.
      $('#sure').addEventListener('click', () => { const c = list[i]; x.sure.add(c); x.drop((q) => q.c === c); fly(true); });
      show();
      $('#cont').focus({ preventScroll: true });
    },

    /** A word is heard; which picture is it? */
    gambar({ c }, x) {
      const seen = new Set([pictureOf(c.h)]);
      const others = h.shuffle(x.album).filter((o) => { const p = pictureOf(o.h); if (o.h === c.h || h.alike(o, c) || seen.has(p)) return false; seen.add(p); return true; }).slice(0, 3);
      const list = h.shuffle([c, ...others]);
      h.askOptions(x, {
        body: `<div class="prompt"><span class="label">Dengarkan, lalu pilih gambarnya</span><button type="button" class="l-play" id="play" aria-label="Putar lagi">${icon('sound')}</button></div>`,
        cls: 'l-pics', opts: list.map((o) => `${picture(pictureOf(o.h))}<span class="l-lbl"></span>`), a: list.indexOf(c),
        bind: () => { $('#play').addEventListener('click', () => h.say(c.h, c.p)); h.say(c.h, c.p); },
        mark: (ok) => h.markWord(c, ok),
        after: () => {
          $$('.l-lbl').forEach((el, k) => { el.innerHTML = `<span class="hz" lang="zh-CN">${hz(list[k])}</span><small>${esc(h.shortMeaning(list[k].m))}</small>`; });
          h.say(c.h, c.p);
          return [`<span class="ans"><span class="hz" style="font-size:22px">${hz(c)}</span> ${h.py(c.p)}: ${esc(c.m)}</span>`];
        },
      });
    },

    /** Words and their meanings, to be matched. */
    jodoh({ list }, x) {
      const a = h.shuffle(list); let b = h.shuffle(list);
      if (b.every((c, i) => c === a[i])) b = [...b.slice(1), b[0]];
      stage().innerHTML = `<div class="q"><p class="l-hint">Jodohkan kata dan artinya</p><div class="l-match"><div>${a.map((c, i) => `<button type="button" class="l-tile" data-i="${i}" data-s="a"><span class="hz${[...c.h].length > 4 ? ' sm' : ''}" lang="zh-CN">${hz(c)}</span></button>`).join('')}</div>
        <div>${b.map((c, i) => `<button type="button" class="l-tile" data-i="${i}" data-s="b">${pic(c)}<small>${esc(h.shortMeaning(c.m))}</small></button>`).join('')}</div></div></div><div id="fb" aria-live="polite"></div>`;
      const cardOf = (t) => (t.dataset.s === 'a' ? a : b)[t.dataset.i];
      let held = null; let left = list.length; let miss = 0;
      $$('.l-tile').forEach((t) => t.addEventListener('click', () => {
        if (t.classList.contains('done')) return;
        const c = cardOf(t);
        if (t.dataset.s === 'a') h.say(c.h, c.p);
        if (!held || held.dataset.s === t.dataset.s) {
          held?.classList.remove('held'); held?.setAttribute('aria-pressed', 'false');
          held = held === t ? null : t;
          held?.classList.add('held'); held?.setAttribute('aria-pressed', 'true');
          return;
        }
        const two = [held, t]; const ok = cardOf(held) === c;
        held.classList.remove('held'); held.setAttribute('aria-pressed', 'false'); held = null;
        if (!ok) { miss++; two.forEach(shake); return; }
        if (t.dataset.s === 'b') h.say(c.h, c.p);
        two.forEach((el) => { el.classList.add('done'); el.disabled = true; pop(el, 0, 1.06); });
        left--;
        if (left) return;
        x.mark(!miss); h.studied(miss ? 0 : 1, 1); h.save();
        h.verdict(!miss, miss ? '' : '', x.next, { right: 'Semua cocok!', wrong: `Selesai, ${miss} kali salah pilih.`, soft: true });
      }));
    },

    /** A sentence whose parts are changed until it says what is asked: table = { z: [part of the sentence, or the number of a slot], o: [[[words, meaning], …], …], w: names of the slots }. */
    rangkai({ table, goal, tr }, x) {
      const { z, o, w = [] } = table;
      const now = goal.map((g, i) => (g + 1 + Math.floor(Math.random() * (o[i].length - 1))) % o[i].length); // every slot begins with another one
      stage().innerHTML = `<div class="q l-swap"><p class="l-hint">Ubah kalimatnya sampai artinya:</p><p class="l-goal">${esc(tr)}</p><div class="l-line"></div>
        ${o.map((list, i) => `<div class="l-slot${list.length === 3 && list.every(([words]) => words.map((q) => q[0]).join('').length < 5) ? ' three' : ''}"><span>${esc(w[i] || `Bagian ${i + 1}`)}</span><div>${list.map(([words], k) => { const only = words.length === 1 ? pictureOf(words[0][0]) : ''; return `<button type="button" class="l-tile" data-i="${i}" data-k="${k}">${picture(only)}<span class="hz" lang="zh-CN">${words.map(([a, p]) => (p ? hz({ h: a, p }) : esc(a))).join('')}</span></button>`; }).join('')}</div></div>`).join('')}</div>
        <div id="fb" class="still"><div class="row"><button type="button" class="btn primary grow" id="cont">Periksa</button></div></div>`;
      const words = () => z.flatMap((part) => (typeof part === 'number' ? o[part][now[part]][0] : [part]));
      const draw = (changed = -1) => {
        let k = 0; const marks = []; const at = [];
        z.forEach((part) => { const n = typeof part === 'number' ? o[part][now[part]][0].length : 1; for (let j = 0; j < n; j++) { if (typeof part === 'number') { marks.push(k); if (part === changed) at.push(k); } k++; } });
        const list = words(); const first = list.findIndex(([, p]) => p);
        const cased = list.map(([a, p], n) => [a, n === first ? p.charAt(0).toUpperCase() + p.slice(1) : p]);
        $('.l-line').innerHTML = sentence(cased, { keys: marks });
        if (at.length) { const all = $$('.l-line .w'); const isWord = list.map(([, p]) => Boolean(p)); at.forEach((n) => { const el = isWord[n] && all[isWord.slice(0, n).filter(Boolean).length]; if (el) move(el, [{ transform: 'translateY(-18px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 200, { easing: SPRING }); }); }
        $$('.l-slot .l-tile').forEach((t) => t.setAttribute('aria-pressed', String(now[t.dataset.i] === Number(t.dataset.k))));
      };
      $$('.l-slot .l-tile').forEach((t) => t.addEventListener('click', () => {
        const [i, k] = [Number(t.dataset.i), Number(t.dataset.k)];
        if (now[i] === k) return;
        now[i] = k; draw(i);
        const [a, p] = o[i][k][0][0]; if (o[i][k][0].length === 1) h.say(a, p); else h.saySentence(o[i][k][0].map((q) => q[0]).join(''), o[i][k][0]);
      }));
      draw();
      $('#cont').addEventListener('click', () => {
        const ok = now.every((n, i) => n === goal[i]);
        if (!ok) { goal.forEach((g, i) => { now[i] = g; }); draw(); }
        $$('.l-slot .l-tile').forEach((t) => { t.disabled = true; });
        x.mark(ok); h.studied(ok ? 1 : 0, 1); h.save();
        $('#fb').classList.remove('still');
        h.verdict(ok, ok ? '' : '<span class="ans">Kalimatnya kini sudah benar di atas.</span>', x.next);
        const list = words(); h.saySentence(list.map((q) => q[0]).join(''), list);
      });
      $('#cont').focus({ preventScroll: true });
    },

    /** The dialogue once more, with the learner in it: what to say is given in Indonesian, and may be said aloud afterwards. */
    peran({ part, role, spec }, x) {
      const { me, turns, s } = role;
      const name = part.find((l) => l.who.hz === me).who.name;
      stage().innerHTML = scene(spec, titleCard('Giliran Anda', `Anda menjadi ${name}`, s || 'Pilih kalimat yang pas untuk percakapan ini.'));
      h.fit();
      const cast = company(spec, part, me);
      unfold($('.l-title'), 60);
      let n = 0;
      const turn = () => {
        $('.l-title')?.remove();
        const { line, before, opts } = turns[n];
        x.head(n);
        const hear = (k) => { if (k === before.length) { choose(line, opts); return; } cast.speak(before[k]); if (k === before.length - 1) choose(line, opts); else foot('Berikutnya', () => hear(k + 1)); };
        if (before.length) hear(0); else { $('.l-say').innerHTML = ''; choose(line, opts); }
      };
      const choose = (line, opts) => {
        panel(`<p class="l-ask"><small>Katakan:</small> ${esc(line.tr)}</p><div class="l-replies">${opts.map((o, k) => `<button type="button" class="opt" data-k="${k}"><kbd>${k + 1}</kbd><span>${still(o.words)}</span></button>`).join('')}</div>`);
        let miss = false; let done = false;
        $$('.l-foot .opt').forEach((b) => b.addEventListener('click', () => {
          if (done) return;
          if (opts[b.dataset.k] !== line) { miss = true; b.disabled = true; b.classList.add('wrong'); shake(b); return; }
          done = true;
          x.tell(!miss, 'peran'); h.studied(miss ? 0 : 1, 1); h.save();
          cast.speak(line); if (!miss) cast.glad();
          n++;
          const go = n < turns.length ? turn : x.next;
          $('.l-foot').innerHTML = `<div class="row l-aloud">${h.canHear() ? `<button type="button" class="l-round mic" id="mic" aria-label="Ucapkan">${icon('mic')}</button><p id="heard" aria-live="polite">Ucapkan juga kalimat ini</p>` : `<div class="grow">${h.recBtns(line.zh)}</div>`}<button type="button" class="btn primary" id="cont">Lanjut</button></div>`;
          $('#mic')?.addEventListener('click', () => h.listenFor($('#mic'), line.words, (best) => {
            if (!$('#heard')) return;
            const lost = line.words.filter((w, k) => h.isWord(w) && !best[k]).map(([w, p]) => zh(w, p));
            $('#heard').innerHTML = lost.length ? `Belum terdengar: <span class="hz" lang="zh-CN">${esc([...new Set(lost)].join('、'))}</span>` : `${icon('check')} Semua kata terdengar.`;
          }));
          $('#cont').addEventListener('click', () => { h.stopSpeech(); go(); });
          $('#cont').focus({ preventScroll: true });
          fitCast();
        }));
      };
      $('.l-foot').innerHTML = '<div class="row"><button type="button" class="btn primary grow" id="cont">Mulai</button></div>';
      $('#cont').addEventListener('click', turn);
      $('#cont').focus({ preventScroll: true });
    },
  };
}

/** What a text without a dialogue begins with: its place, and who it tells about. */
export const vista = (spec, by = []) => `<div class="l-vista">${place(spec)}${by.slice(0, 2).map(([who, voice], k) => `<div class="l-cast ${k ? 'right' : 'left'}${isSmall(who, voice) ? ' small' : ''}">${person(who, { voice })}</div>`).join('')}</div>`;
