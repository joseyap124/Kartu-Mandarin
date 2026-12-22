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
 * on the phone and over the internet (cmn-cn-x-ccc-local and -network) has one number.
 */
export function mandarinVoices(list, native = false) {
  const all = [...(list || [])].map((v, at) => ({ id: String(v?.voiceURI || v?.name || ''), name: String(v?.name || ''), lang: v?.lang, net: v?.localService === false, at, raw: v })).filter((v) => v.id);
  const main = all.filter((v) => isMandarin(v.lang));
  const out = main.length ? main : all.filter((v) => isTaiwan(v.lang));
  if (native) {
    const speakers = [];
    // "zh-CN-language" is Google's name for the phone's own choice, which the app offers by itself.
    return out.filter((v) => !/-language$/i.test(v.id)).map((v) => {
      const who = v.id.replace(/[-_](local|network)$/i, '');
      if (!speakers.includes(who)) speakers.push(who);
      return { ...v, name: `Suara ${speakers.indexOf(who) + 1}` };
    });
  }
  const sorted = out.map((v) => ({ ...v, rank: rank(v.name), name: short(v.name) })).sort((a, b) => b.rank - a.rank || a.at - b.at);
  return sorted.map(({ rank: _, ...v }) => v);
}

/** The voice to use: the chosen one, else (or when it needs the internet and there is none) the best that works. */
export function pickVoice(voices, id = '', online = true) {
  const usable = voices.filter((v) => online || !v.net);
  return usable.find((v) => v.id === id) || usable[0] || null;
}
