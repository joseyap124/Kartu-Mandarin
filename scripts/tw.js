// Taiwan forms where CC-CEDICT lists two (那裏 and 那裡). Used by trad.js and cedict.js.
const TW = { 裏: '裡', 爲: '為', 羣: '群', 綫: '線', 衆: '眾', 啓: '啟', 峯: '峰', 牀: '床', 敎: '教' };
export const tw = (t) => [...t].map((ch) => TW[ch] || ch).join('');
