import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actorVoice, isMandarin, mandarinVoices, pickVoice } from '../web/lib/voice.js';

const v = (name, lang, localService = true, voiceURI = name) => ({ name, lang, localService, voiceURI });

test('mainland Mandarin in every spelling, never Cantonese, Taiwan or a dialect', () => {
  for (const l of ['zh-CN', 'zh_CN', 'cmn-CN', 'cmn-Hans-CN', 'zh-Hans-CN', 'zh_CN_#Hans', 'zh', 'zho']) assert.ok(isMandarin(l), l);
  for (const l of ['zh-TW', 'zh_TW_#Hant', 'zh-HK', 'zh_HK_#Hant', 'yue-HK', 'yue', 'zh-CN-liaoning', 'zh-CN-shaanxi', 'zh-CN-sichuan', 'zhe', 'en-US', '', undefined]) assert.ok(!isMandarin(l), String(l));
});

test('Edge: the natural online voice before the old one that is listed first', () => {
  const list = [v('Microsoft David - English (United States)', 'en-US'), v('Microsoft Huihui - Chinese (Simplified, PRC)', 'zh-CN'),
    v('Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)', 'zh-CN', false), v('Microsoft Xiaobei Online (Natural) - Chinese (Northeastern Mandarin)', 'zh-CN-liaoning', false),
    v('Microsoft HiuGaai Online (Natural) - Chinese (Cantonese Traditional)', 'zh-HK', false)];
  const got = mandarinVoices(list);
  assert.deepEqual(got.map((x) => [x.name, x.net]), [['Xiaoxiao (Natural)', true], ['Huihui', false]]);
  assert.equal(got[0].raw, list[2]);
  // No internet: the voice that works, whatever was chosen.
  assert.equal(pickVoice(got, got[0].id, false).name, 'Huihui');
  assert.equal(pickVoice(got, got[1].id).name, 'Huihui');
  assert.equal(pickVoice(got, 'dihapus').name, 'Xiaoxiao (Natural)');
});

test("Mac and iPhone: Apple's toy voices come after the real one, though they are listed before it", () => {
  const list = [v('Eddy (Chinese (China mainland))', 'zh-CN'), v('Flo (Chinese (China mainland))', 'zh-CN'), v('Grandma (Chinese (China mainland))', 'zh-CN'), v('Meijia', 'zh-TW'), v('Sinji', 'zh-HK'),
    v('Tingting', 'zh-CN'), v('Google 普通话（中国大陆）', 'zh-CN', false)];
  assert.deepEqual(mandarinVoices(list).map((x) => x.name), ['Google 普通话', 'Tingting', 'Eddy', 'Flo', 'Grandma']);
});

test('Linux: eSpeak last; Taiwan only when there is nothing else; Cantonese never', () => {
  assert.deepEqual(mandarinVoices([v('eSpeak Chinese (Mandarin)', 'zh-CN'), v('Lain', 'zh-CN')]).map((x) => x.name), ['Lain', 'eSpeak Chinese']);
  assert.deepEqual(mandarinVoices([v('Sinji', 'zh-HK'), v('Meijia', 'zh-TW')]).map((x) => x.name), ['Meijia']);
  assert.deepEqual(mandarinVoices([v('Sinji', 'zh-HK')]), []);
  assert.equal(pickVoice([], 'x'), null);
  assert.deepEqual(mandarinVoices(undefined), []);
});

test('Android: numbered by speaker, with the place in the whole list the plugin asks for', () => {
  const a = (id, lang, net) => ({ voiceURI: id, name: 'Tionghoa Tiongkok', lang, localService: !net });
  const list = [a('cmn-cn-x-ccc-local', 'zh-CN'), a('cmn-cn-x-ccc-network', 'zh-CN', true), a('cmn-cn-x-ssa-local', 'zh-CN'), a('cmn-tw-x-ctc-local', 'zh-TW'), a('en-us-x-iob-local', 'en-US'),
    a('yue-hk-x-yud-local', 'yue-HK'), a('zh-CN-language', 'zh-CN')];
  assert.deepEqual(mandarinVoices(list, true).map((x) => [x.name, x.net, x.at, x.note]), [['Suara 1', false, 0, 'Tanpa internet'], ['Suara 1', true, 1, ''], ['Suara 2', false, 2, '']]);
});

test('one voice listed twice under one name is one voice (it could not be told apart, nor picked)', () => {
  const a = (id, lang) => ({ voiceURI: id, name: 'Tionghoa', lang, localService: true });
  const list = [a('en-US', 'en-US'), a('zh-CN', 'zh-CN'), a('zh-CN', 'zh-Hans-CN')];
  assert.deepEqual(mandarinVoices(list, true).map((x) => [x.id, x.name, x.at, x.note]), [['zh-CN', 'Suara 1', 1, '']]);
  assert.deepEqual(mandarinVoices([v('Tingting', 'zh-CN'), v('Tingting', 'zh-Hans-CN'), v('Lili', 'zh-CN')]).map((x) => [x.name, x.at]), [['Tingting', 0], ['Lili', 2]]);
});

test('speakers of a dialogue: a man gets a man’s voice when there is one, else everybody the same voice, higher or lower', () => {
  const [woman, man] = [{ id: 'w', name: 'Xiaoxiao', net: false }, { id: 'm', name: 'Yunxi', net: true }];
  assert.deepEqual(actorVoice([woman, man], woman, undefined), { voice: woman, pitch: 1 });
  assert.deepEqual(actorVoice([woman, man], woman, 'l'), { voice: man, pitch: 1 });
  assert.equal(actorVoice([woman, man], woman, 'l', '', false).voice, woman, 'the man needs the internet');
  assert.equal(actorVoice([woman, man], woman, 'l', 'w').voice, woman, 'the learner chose this voice');
  const only = (kind) => actorVoice([woman], woman, kind);
  assert.ok(['l', 'k', 'p', 'q', 'n', 'a'].every((kind) => only(kind).voice === woman));
  assert.equal(new Set(['l', 'k', 'p', 'q', 'n', 'a'].map((kind) => only(kind).pitch)).size, 6, 'told apart by how high they are');
  assert.ok(only('k').pitch < only('l').pitch && only('l').pitch < only('p').pitch && only('p').pitch < only('q').pitch && only('q').pitch < only('a').pitch);
  assert.ok(actorVoice([man], man, 'p').pitch > actorVoice([man], man, 'l').pitch, 'a man’s voice chosen for everything');
  assert.equal(actorVoice([], null, 'l').voice, null);
});
