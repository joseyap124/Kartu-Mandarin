// The people of the stories, drawn for this app from the same few parts: hair, face, clothes. Box 200 × 260, standing on y = 260.
// Who is who: CLAUDE.md, "Kesinambungan cerita bab".
import { dots } from './pixel.js';

const INK = '#2a1512';
const SKIN = { // face, its shade, cheeks
  sawo: ['#dfa478', '#c98b60', '#d9705a'], kuning: ['#f3c9a6', '#dfae87', '#e58c74'], terang: ['#f7d0b0', '#e5b48f', '#f0897d'], hangat: ['#ecbb93', '#d6a077', '#d9806a'], tua: ['#e9bd99', '#cf9f79', '#d98a74'],
};
// skin, hair, hair style, clothes, collar, and what else tells the person: glasses, a hat, a doctor's coat, an apron, a beard …
const WHO = {
  安妮: ['sawo', '#33201b', 'long', '#e2a01f', '#fff4df'],
  大文: ['hangat', '#231a1a', 'short', '#2f6fb0', '#dce9f6'],
  小月: ['terang', '#33221f', 'buns', '#c8102e', '#ffe9df', { small: true }],
  美子: ['terang', '#4a2f27', 'fringe', '#d9668c', '#fff0f5'],
  王老师: ['kuning', '#4a3a38', 'bob', '#1f7a5a', '#e8f5ee', { glasses: true, ring: true }],
  王先生: ['hangat', '#4c4342', 'short', '#6b5a52', '#f3ece7', { glasses: true }],
  爷爷: ['tua', '#d9d4cf', 'bald', '#4f6b7f', '#eef3f6', { brows: '#d9d4cf', beard: '#e6e1dc', lines: true }],
  奶奶: ['tua', '#cfc8c4', 'knot', '#8a4f6b', '#f8e9f0', { glasses: true, lines: true, ring: true }],
  小李: ['kuning', '#2b1d1a', 'pony', '#3d8f8a', '#e4f5f3'],
  哥哥: ['hangat', '#2b1d1a', 'quiff', '#5a7d3a', '#eef5e4'],
  '姐姐/n': ['terang', '#3a241e', 'fringe', '#a8577a', '#fff0f5'],
  '姐姐/q': ['sawo', '#2b1b17', 'long', '#8a4fa3', '#f5e9fa'],
  老人: ['tua', '#e2ddd8', 'bald', '#7a6a58', '#f3ece4', { brows: '#e2ddd8', moustache: '#e2ddd8', lines: true }],
  服务员: ['kuning', '#2a1d1b', 'pony', '#2a2224', '#fff', { apron: '#c8102e' }],
  工作人员: ['hangat', '#2a1d1b', 'short', '#2c4a73', '#fff', { tie: '#c8102e', badge: true }],
  邻居: ['kuning', '#5a4540', 'curly', '#c4703a', '#fff0e2', { ring: true }],
  '经理/l': ['kuning', '#2a1f1d', 'part', '#33394a', '#fff', { tie: '#2f6fb0', jacket: true }],
  '经理/k': ['hangat', '#5a504d', 'part', '#3f3a45', '#fff', { tie: '#9a2f3f', jacket: true, glasses: true }],
  先生: ['hangat', '#4c4342', 'short', '#8d6b4f', '#f3ece7', { apron: '#2f7a5a', moustache: '#4c4342' }],
  '房东/k': ['tua', '#8b827d', 'part', '#7a5a45', '#f3ece7', { glasses: true }],
  '房东/n': ['kuning', '#5a4540', 'curly', '#7d5a96', '#f3e9fa', { ring: true }],
  同学们: ['kuning', '#33221f', 'fringe', '#4d7fc0', '#eaf2fb'],
  学生: ['terang', '#3a241e', 'pony', '#d98a2b', '#fff4e2'],
  女士: ['kuning', '#3a2622', 'bob', '#96506e', '#fff0f5', { ring: true }],
  大家: ['terang', '#2b1d1a', 'fringe', '#4d8f5f', '#eaf6ec'],
  药师: ['kuning', '#33221f', 'bob', '#fff', '#dcebf2', { coat: true, glasses: true }],
  男人: ['hangat', '#2a1f1d', 'short', '#4a5a6a', '#eef2f5'],
  司机: ['hangat', '#3a302e', 'short', '#4f6f8f', '#eef3f8', { cap: '#33475c', moustache: '#3a302e' }],
  大爷: ['tua', '#cfc8c4', 'bald', '#3f5a4c', '#edf4ef', { cap: '#4b5a50', brows: '#cfc8c4', lines: true }],
  老板: ['hangat', '#4c4342', 'short', '#d3743a', '#fff0e2', { apron: '#1f7a5a' }],
  医生: ['hangat', '#2a1f1d', 'part', '#fff', '#cfe3ee', { coat: true, scope: true }],
  男生: ['hangat', '#2b1d1a', 'quiff', '#b8472f', '#fbeae4'],
  老师: ['kuning', '#3a2622', 'pony', '#456f9f', '#eaf2fb', { glasses: true }],
  画家: ['kuning', '#4a3a34', 'waves', '#6a4f8a', '#f1eafa', { cap: '#c8102e', beret: true }],
  李叔叔: ['hangat', '#4c4342', 'short', '#5d6f45', '#f0f4e8'],
  同学: ['terang', '#2b1d1a', 'quiff', '#e0803a', '#fff0e2', { small: true }],
  // Those of the stories of HSK 5 and 6.
  姥姥: ['tua', '#cfc8c4', 'curly', '#a3423f', '#fbe9e4', { lines: true, ring: true }],
  姥爷: ['tua', '#d9d4cf', 'part', '#46618a', '#eef3f6', { glasses: true, brows: '#d9d4cf', lines: true }],
  安妮妈妈: ['sawo', '#3a2a26', 'knot', '#1f7a5a', '#f6ead2', { ring: true }],
  安妮爸爸: ['sawo', '#4c4342', 'short', '#8a4a2a', '#f6ead2', { moustache: '#4c4342' }],
  大文妈妈: ['hangat', '#3a2622', 'bob', '#8a4f6b', '#f8e9f0', { ring: true }],
  大文爸爸: ['hangat', '#5a504d', 'part', '#5d6f45', '#f0f4e8', { glasses: true }],
  叔叔: ['sawo', '#33201b', 'short', '#5d7a3a', '#f3ece4', { cap: '#c9a25a' }],
  刘阿姨: ['kuning', '#5a4540', 'curly', '#7d5a96', '#f3e9fa', { ring: true }],
  王阿姨: ['kuning', '#6a5a55', 'bob', '#c8102e', '#ffe9df', { badge: true, lines: true }],
  张大夫: ['tua', '#b9b1ac', 'bald', '#fff', '#cfe3ee', { coat: true, scope: true, brows: '#b9b1ac', lines: true }],
  阿强: ['hangat', '#241a19', 'quiff', '#c4703a', '#fff0e2', { glasses: true }],
  老周: ['tua', '#8b827d', 'short', '#4f6b7f', '#eef3f6', { lines: true }],
  王总: ['hangat', '#4c4342', 'part', '#2a2f45', '#fff', { tie: '#c8102e', jacket: true }],
  赵教授: ['kuning', '#6a5f5b', 'part', '#3f3a45', '#f3ece7', { glasses: true, tie: '#5a504d', jacket: true, brows: '#5a504d', lines: true }],
  钱教授: ['tua', '#e2ddd8', 'bald', '#5a4a3f', '#f5efe8', { glasses: true, jacket: true, brows: '#e2ddd8', lines: true }],
  校长: ['hangat', '#5a504d', 'part', '#3c4f7a', '#fff', { jacket: true, tie: '#1f7a5a', badge: true }],
  记者: ['terang', '#2b1d1a', 'bob', '#2f6fb0', '#fff', { jacket: true, badge: true }],
  导游: ['hangat', '#2a1f1d', 'short', '#2f7a5a', '#fff', { cap: '#e2a01f', badge: true }],
  博主: ['terang', '#4a2f27', 'waves', '#8a4fa3', '#f5e9fa', { ring: true }],
  刘教授: ['tua', '#b9b1ac', 'part', '#5a4a3f', '#f5efe8', { glasses: true, jacket: true, tie: '#7a3a3a', lines: true }],
  店员: ['terang', '#33221f', 'bob', '#c8102e', '#fff', { badge: true }],
  老奶奶: ['tua', '#e0dad6', 'knot', '#4f6f7a', '#eaf2f4', { lines: true }],
  大夫: ['hangat', '#3a302e', 'part', '#fff', '#cfe3ee', { coat: true, scope: true, glasses: true }],
  高律师: ['kuning', '#241a19', 'part', '#2a2f45', '#fff', { tie: '#8a1f33', jacket: true }],
  小张: ['hangat', '#241a19', 'quiff', '#3f8a9a', '#e6f4f6'],
  张师傅: ['hangat', '#5a504d', 'short', '#46618a', '#e9eff7', { cap: '#e2a01f' }],
  负责人: ['kuning', '#4a3a38', 'bob', '#3c4f7a', '#fff', { jacket: true, ring: true }],
  售票员: ['terang', '#2b1d1a', 'knot', '#2c4a73', '#fff', { tie: '#c8102e', badge: true }],
  教练: ['hangat', '#2a1f1d', 'short', '#c8102e', '#fff', { cap: '#c8102e', whistle: true }],
  珊珊: ['sawo', '#33201b', 'buns', '#e0709a', '#fff0f5', { small: true }],
  姑姑: ['hangat', '#6a5a55', 'waves', '#b0503f', '#fbe9e4', { ring: true, lines: true }],
  太奶奶: ['tua', '#efeae6', 'bob', '#7d5a96', '#f3e9fa', { lines: true }],
  周大爷: ['tua', '#b9b1ac', 'short', '#6b5a3f', '#f5efe0', { brows: '#b9b1ac', lines: true }],
  乐乐: ['hangat', '#231a1a', 'quiff', '#3f8a5a', '#eaf6ec', { small: true }],
  舅舅: ['sawo', '#4c4342', 'short', '#3f6b6b', '#e6f2f0', { moustache: '#4c4342', lines: true }],
  小方: ['terang', '#2b1d1a', 'part', '#4d7fc0', '#eaf2fb', { glasses: true }],
  小美: ['terang', '#4a2f27', 'bob', '#e0803a', '#fff0e2'],
  阿花: ['sawo', '#2b1b17', 'pony', '#d94f7a', '#fff0f5', { small: true }],
  林院长: ['tua', '#8b827d', 'part', '#2f4a5a', '#eef3f6', { glasses: true, jacket: true, tie: '#7a3a3a', lines: true }],
  王副总裁: ['hangat', '#3a302e', 'part', '#3a2f3f', '#fff', { jacket: true, tie: '#e2a01f' }],
  高会计: ['kuning', '#2b1d1a', 'knot', '#3c4f7a', '#fff', { glasses: true, jacket: true }],
  哈山: ['sawo', '#2a1f1d', 'short', '#8a2f3a', '#f6ead2', { moustache: '#2a1f1d' }],
  迪拉: ['sawo', '#2b1b17', 'waves', '#3d8f8a', '#e4f5f3'],
  刘军: ['hangat', '#1f1817', 'short', '#5f6f3a', '#f0f4e8', { cap: '#4f5f30' }],
  李老师: ['terang', '#4a2f27', 'pony', '#4d8f5f', '#eaf6ec', { apron: '#e2a01f' }],
  小周: ['kuning', '#33221f', 'fringe', '#2f8f9a', '#e4f5f6'],
  小伙子: ['kuning', '#241a19', 'quiff', '#6a4f8a', '#f1eafa'],
  老教授: ['tua', '#e2ddd8', 'part', '#4a3f55', '#f3ece7', { glasses: true, jacket: true, moustache: '#e2ddd8', lines: true }],
  杨老师: ['hangat', '#8b827d', 'short', '#46618a', '#eef3f6', { glasses: true, lines: true }],
  岩温: ['sawo', '#1f1716', 'part', '#a3423f', '#f2d58a'],
  秦老板: ['tua', '#8b827d', 'short', '#7a5a45', '#f3ece7', { apron: '#3f5a4c', moustache: '#8b827d', lines: true }],
  丽娜: ['sawo', '#33201b', 'bob', '#5a7d3a', '#eef5e4', { glasses: true }],
};
/** Someone without a drawing of their own, by the voice they speak with (web/lib/listen.js). */
const BY_VOICE = { l: '男人', k: '李叔叔', p: '学生', q: '女士', n: '邻居', a: '同学' };

const BACK = {
  long: 'M46 118C38 58 66 34 100 34C134 34 162 58 154 118C152 150 160 176 156 200C142 210 58 210 44 200C40 176 48 150 46 118Z',
  fringe: 'M44 116C36 58 66 34 100 34C134 34 164 58 156 116C158 138 162 152 158 168C146 176 54 176 42 168C38 152 42 138 44 116Z',
  waves: 'M42 114C34 56 66 32 100 32C134 32 166 56 158 114C168 126 162 138 166 150C160 164 146 160 142 168H58C54 160 40 164 34 150C38 138 32 126 42 114Z',
  bob: 'M40 116C34 58 66 32 100 32C134 32 166 58 160 116C160 146 168 164 164 182C152 192 140 190 134 182H66C60 190 48 192 36 182C32 164 40 146 40 116Z',
  short: 'M48 104C42 58 68 38 100 38C132 38 158 58 152 104C152 118 148 124 146 128H54C52 124 48 118 48 104Z',
  buns: 'M44 112C40 62 66 38 100 38C134 38 160 62 156 112C156 132 146 146 140 150H60C54 146 44 132 44 112Z',
  pony: 'M48 108C42 60 68 36 100 36C132 36 158 60 152 108C152 122 148 128 146 132H54C52 128 48 122 48 108Z',
};
BACK.quiff = BACK.short; BACK.part = BACK.short;
const FRONT = {
  long: 'M52 108C50 66 74 48 104 48C132 48 150 68 148 108C142 92 130 80 112 72C98 88 74 94 58 94Z',
  fringe: 'M50 112C46 64 74 46 100 46C126 46 154 64 150 112C147 100 145 92 143 88C132 92 118 92 108 88C96 93 74 94 58 89C54 96 52 104 50 112Z',
  waves: 'M50 110C44 64 70 44 100 44C132 44 156 64 150 110C146 92 138 80 128 74C116 86 92 80 84 74C74 86 56 90 50 110Z',
  bob: 'M50 112C46 66 72 46 100 46C130 46 154 66 150 112C144 96 138 84 126 74C108 84 74 82 62 84C56 92 52 100 50 112Z',
  short: 'M51 102C48 62 72 44 102 44C132 44 152 62 149 102C146 92 142 84 136 78C116 84 88 80 74 74C62 80 54 90 51 102Z',
  buns: 'M52 104C48 64 74 46 100 46C126 46 152 64 148 104C142 90 134 84 124 84H76C66 84 58 90 52 104Z',
  pony: 'M51 106C46 64 72 44 102 44C132 44 154 64 149 106C144 88 132 78 118 70C102 82 72 84 60 88C55 94 52 100 51 106Z',
  quiff: 'M51 102C46 66 66 48 88 46C84 38 90 30 104 32C100 38 104 42 110 44C136 46 152 64 149 102C146 90 140 82 130 76C112 78 96 70 90 62C84 76 60 84 51 102Z',
  part: 'M51 102C46 62 72 42 104 42C134 42 154 62 149 102C146 88 140 76 130 70C108 72 86 66 78 58C76 72 60 82 51 102Z',
};
const hairBack = (style, c) => {
  if (style === 'bald') return `<path d="M46 118C40 96 46 80 56 72H144C154 80 160 96 154 118C152 128 148 132 144 134H56C52 132 48 128 46 118Z" fill="${c}"/>`;
  if (style === 'curly') return `${[[50, 84, 21], [44, 112, 20], [48, 138, 18], [150, 84, 21], [156, 112, 20], [152, 138, 18], [66, 58, 22], [134, 58, 22], [100, 46, 26]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('')}`;
  if (style === 'knot') return `<circle cx="100" cy="26" r="20" fill="${c}"/><path d="${BACK.short}" fill="${c}"/>`;
  return `${style === 'buns' ? `<circle cx="48" cy="58" r="21" fill="${c}"/><circle cx="152" cy="58" r="21" fill="${c}"/>` : ''}${style === 'pony' ? `<path d="M140 56C170 50 182 78 176 112C172 138 166 152 158 160C154 136 158 104 140 84Z" fill="${c}"/>` : ''}<path d="${BACK[style]}" fill="${c}"/>`;
};
const hairFront = (style, c) => {
  if (style === 'bald') return '';
  if (style === 'curly') return `${[[64, 74, 15], [82, 62, 16], [102, 58, 16], [122, 63, 16], [138, 76, 14]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('')}`;
  return `<path d="${FRONT[style === 'knot' ? 'buns' : style]}" fill="${c}"/>${style === 'buns' ? '<path d="M36 74Q48 84 60 74M140 74Q152 84 164 74" stroke="#c8102e" stroke-width="7" fill="none" stroke-linecap="round"/>' : ''}${style === 'pony' ? '<path d="M141 66l11 -9" stroke="#e2a01f" stroke-width="8" stroke-linecap="round"/>' : ''}`;
};
const known = (name, voice) => WHO[`${name}/${voice}`] || WHO[name] || WHO[`${name}/n`];
/** Is there a drawing for that name? */
export const drawn = (name) => Boolean(known(name, ''));
export const isSmall = (name, voice) => Boolean((known(name, voice) || [])[5]?.small);

/** `name` (as the text calls them, 安妮), standing. `portrait`: only the face, for a small circle. */
export function person(name, { voice = '', portrait = false, cls = '' } = {}) {
  const [skin, hair, style, shirt, collar, x = {}] = known(name, voice) || WHO[BY_VOICE[voice]] || WHO.男人;
  const [face, shade, cheek] = SKIN[skin];
  const eye = (at) => `<ellipse cx="${at}" cy="112" rx="5.4" ry="7.2" fill="${INK}"/><circle cx="${at - 1.6}" cy="109" r="2" fill="#fff"/>`;
  const brow = x.brows || hair;
  const cloth = `<path d="M30 262C32 206 58 184 84 178H116C142 184 168 206 170 262Z" fill="${shirt}"${x.coat ? ' stroke="#c9d6de" stroke-width="2"' : ''}/><path d="M58 262Q60 232 54 216M142 262Q140 232 146 216" stroke="#000" stroke-opacity=".14" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M78 180Q100 206 122 180L118 172H82Z" fill="${collar}"/>${x.tie || x.jacket || x.coat ? `<path d="M82 176L100 212L118 176L112 262H88Z" fill="${collar}"/>` : ''}${x.tie ? `<path d="M94 190H106L109 200L104 208L110 250L100 260L90 250L96 208L91 200Z" fill="${x.tie}"/>` : ''}
    ${x.jacket || x.coat ? `<path d="M80 178L98 216L92 262H60L66 214L58 208ZM120 178L102 216L108 262H140L134 214L142 208Z" fill="${shirt}"${x.coat ? ' stroke="#c9d6de" stroke-width="2"' : ' stroke="#0003" stroke-width="2"'}/>` : ''}${x.apron ? `<path d="M70 206Q100 222 130 206L138 262H62Z" fill="${x.apron}"/><path d="M70 208L82 182M130 208L118 182" stroke="${x.apron}" stroke-width="6"/>` : ''}
    ${x.badge ? '<rect x="124" y="214" width="20" height="13" rx="3" fill="#fff" stroke="#b9a08a" stroke-width="1.5"/>' : ''}${x.whistle ? '<path d="M84 182Q100 224 116 182" fill="none" stroke="#f2b53c" stroke-width="3.500"/><circle cx="100" cy="212" r="6" fill="#dfe3e8" stroke="#7b8b98" stroke-width="2"/>' : ''}`;
  const neck = `<path d="M86 148H114V178Q100 192 86 178Z" fill="${shade}"/>${x.scope ? '<path d="M80 180Q78 226 100 228T120 180" fill="none" stroke="#46525c" stroke-width="4.500" stroke-linecap="round"/><circle cx="100" cy="230" r="7" fill="#9fb0bd" stroke="#46525c" stroke-width="3"/>' : ''}`;
  return dots(`<svg class="who${cls && ` ${cls}`}" viewBox="${portrait ? '16 24 168 168' : '0 0 200 260'}" aria-hidden="true"><g class="sway"><g class="nod">${hairBack(style, hair)}</g>${cloth}${neck}
    <g class="nod"><circle cx="50" cy="114" r="9" fill="${shade}"/><circle cx="150" cy="114" r="9" fill="${shade}"/><path d="M52 102C52 70 74 54 100 54C126 54 148 70 148 102C148 140 126 160 100 160C74 160 52 140 52 102Z" fill="${face}"/>
    <ellipse cx="68" cy="130" rx="10" ry="6.500" fill="${cheek}" opacity=".42"/><ellipse cx="132" cy="130" rx="10" ry="6.500" fill="${cheek}" opacity=".42"/>
    <g class="eyes">${eye(80)}${eye(120)}</g><path class="glad" d="M73 114Q80 104 87 114M113 114Q120 104 127 114" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <path d="M71 97Q79 92 88 96M112 96Q121 92 129 97" fill="none" stroke="${brow}" stroke-width="${x.brows ? 5 : 3.4}" stroke-linecap="round"/>${x.lines ? `<path d="M60 118Q57 122 58 127M140 118Q143 122 142 127M84 72Q100 68 116 72" fill="none" stroke="${shade}" stroke-width="2.400" stroke-linecap="round"/>` : ''}
    ${x.glasses ? '<g fill="none" stroke="#3a3030" stroke-width="3"><circle cx="80" cy="112" r="14.500"/><circle cx="120" cy="112" r="14.500"/><path d="M94.500 110Q100 107 105.500 110"/></g>' : ''}
    <path d="M97 125Q100 128 103 125" fill="none" stroke="${shade}" stroke-width="3" stroke-linecap="round"/>${x.beard ? `<path d="M64 138Q82 132 100 134Q118 132 136 138Q132 178 100 184Q68 178 64 138Z" fill="${x.beard}"/>` : ''}${x.moustache ? `<path d="M80 137Q90 128 100 133Q110 128 120 137Q110 139 100 137Q90 139 80 137Z" fill="${x.moustache}"/>` : ''}
    <path class="shut" d="M89 ${x.moustache ? 142 : 138}Q100 ${x.moustache ? 151 : 148} 111 ${x.moustache ? 142 : 138}" fill="none" stroke="#7c2b26" stroke-width="3.600" stroke-linecap="round"/><g class="talk"><path d="M88 ${x.moustache ? 140 : 136}Q100 132 112 ${x.moustache ? 140 : 136}Q111 152 100 152Q89 152 88 136Z" fill="#7a1d22"/><path d="M93 149Q100 143 107 149Q100 153.500 93 149Z" fill="#f58b8f"/></g>
    ${hairFront(style, hair)}${x.ring ? '<circle cx="49" cy="130" r="4" fill="#f0b429"/><circle cx="151" cy="130" r="4" fill="#f0b429"/>' : ''}${x.beret ? `<path d="M42 72C38 40 78 24 112 28C150 32 166 56 156 74C128 62 76 62 42 72Z" fill="${x.cap}"/><path d="M104 28l4 -12" stroke="${x.cap}" stroke-width="6" stroke-linecap="round"/>` : x.cap ? `<path d="M48 78C46 46 72 34 100 34C128 34 154 46 152 78Q100 66 48 78Z" fill="${x.cap}"/><path d="M48 78Q100 62 152 78Q160 84 150 88Q100 72 50 88Q40 84 48 78Z" fill="#0000" stroke="none"/><path d="M50 76Q100 60 150 76Q162 88 146 90Q100 76 54 90Q38 88 50 76Z" fill="#231f22" opacity=".85"/>` : ''}</g></g></svg>`, 'who', `${name}/${voice}${portrait ? '/wajah' : ''}`);
}
export const PEOPLE = Object.keys(WHO);
