// Which device voice reads Mandarin. Phones and browsers list many voices: some speak another kind of
// Chinese, some are toys, and the first one in the list is often the oldest. Pure, tested in
// test/voice.test.js.

// `lang` comes in many forms: zh-CN, zh_CN, cmn-Hans-CN, zh_CN_#Hans.
const tag = (lang) => String(lang ?? '').replace(/[_#]+/g, '-');
/** Mandarin of mainland China: not zh-TW, zh-HK or yue, nor zh-CN-liaoning (a dialect). */
export const isMandarin = (lang) => /^(zh|cmn|zho|chi)(-(cmn|hans|cn|chn))*$/i.test(tag(lang));
/** Mandarin of Taiwan: better than nothing, unlike Cantonese (zh-HK), which reads hanzi another way. */
const isTaiwan = (lang) => /^(zh|cmn|zho|chi)(-(cmn|hant))*-(tw|twn)$/i.test(tag(lang));

// Apple lists these toy voices for every language, before its real one.
const TOY = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
/** How natural a voice of a browser sounds, as far as its name tells. */
function rank(name) {
  if (/espeak/i.test(name)) return 0;
  if (TOY.test(name)) return 1;
  if (/\b(natural|neural|premium)\b/i.test(name)) return 4;
  if (/\benhanced\b|^google\b/i.test(name)) return 3;
  return 2;
}
// "Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)" → "Xiaoxiao (Natural)"; "Eddy (Chinese (China mainland))" → "Eddy".
const short = (name) => name.replace(/^Microsoft\s+/i, '').replace(/\s+Online\b/i, '').replace(/\s+-\s+.*$/, '').replace(/\s*[(（](chinese|中国|中文|普通话|tionghoa|mandarin).*$/i, '').trim() || name;

/**
 * The voices that speak Mandarin, best first, from the list a browser or the Android plugin gives:
 * [{ id, name, net, at, raw }]. `net`: needs the internet; `at`: place in `list`, which the Android
 * plugin asks for. Android gives no names, only codes, so its voices are numbered; the same speaker
 * on the phone and over the internet (cmn-cn-x-ccc-local and -network) has one number and a note.
 * A speech engine without named voices gives each language it knows a voice named after the language, so
 * its one Mandarin voice can stand in the list twice (as zh-CN and as zh-Hans-CN) under the same name.
 * The phone is asked for a voice by its name, so that is one voice.
 */
export function mandarinVoices(list, native = false) {
  const all = [...(list || [])].map((v, at) => ({ id: String(v?.voiceURI || v?.name || ''), name: String(v?.name || ''), lang: v?.lang, net: v?.localService === false, at, raw: v })).filter((v) => v.id);
  const main = all.filter((v) => isMandarin(v.lang));
  const out = (main.length ? main : all.filter((v) => isTaiwan(v.lang))).filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i);
  if (native) {
    // "zh-CN-language" is Google's name for the phone's own choice, which the app offers by itself.
    const own = out.filter((v) => !/-language$/i.test(v.id));
    const who = (v) => v.id.replace(/[-_](local|network)$/i, '');
    const speakers = [...new Set(own.map(who))];
    return own.map((v) => ({ ...v, name: `Suara ${speakers.indexOf(who(v)) + 1}`, note: !v.net && own.some((x) => x.net && who(x) === who(v)) ? 'Tanpa internet' : '' }));
  }
  const sorted = out.map((v) => ({ ...v, rank: rank(v.name), name: short(v.name) })).sort((a, b) => b.rank - a.rank || a.at - b.at);
  return sorted.map(({ rank: _, ...v }) => v);
}

// Voices of browsers known by name to be a man's (Microsoft's Yunxi, Kangkang …). Android's have no names.
const MAN = /\b(yunxi|yunyang|yunjian|yunze|yunhao|yunfeng|yunye|kangkang)\b/i;
// How high the speakers of a dialogue sound next to the usual voice, that of a woman: l man, k older man, p woman,
// q another woman, n older woman, a child. Only a little, as a voice sounds like a machine when it is moved far, and only
// where the recording of a dialogue (lib/spoken.js) is not at hand. Tones stay as they are: the whole voice is higher or lower.
const HIGH = { l: 0.9, k: 0.84, p: 1, q: 1.06, n: 0.95, a: 1.14 };
/**
 * With which voice, and how high, `kind` speaks: a man with a man's voice when there is one and the learner has not
 * chosen a voice (`id`), else everybody with the voice `base`.
 */
export function actorVoice(voices, base, kind, id = '', online = true) {
  if (!HIGH[kind]) return { voice: base, pitch: 1 };
  const deep = kind === 'l' || kind === 'k';
  const man = MAN.test(base?.name || '') ? base : null;
  if (man) return { voice: man, pitch: deep ? HIGH[kind] / HIGH.l : 1.2 * HIGH[kind] };
  const other = deep && !id ? voices.find((v) => MAN.test(v.name) && (online || !v.net)) : null;
  return other ? { voice: other, pitch: HIGH[kind] / HIGH.l } : { voice: base, pitch: HIGH[kind] };
}

/** The voice to use: the chosen one, else (or when it needs the internet and there is none) the best that works. */
export function pickVoice(voices, id = '', online = true) {
  const usable = voices.filter((v) => online || !v.net);
  return usable.find((v) => v.id === id) || usable[0] || null;
}
