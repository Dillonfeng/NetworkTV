const fs = require('fs');

// 1) main.js: LOWBR_HOSTS 精简为真正高码率(3Mbps+)的源
const mp = 'e:/Home PC/NetworkTV/main.js';
let m = fs.readFileSync(mp, 'utf8');
const oldRe = String.raw`const LOWBR_HOSTS = /74\.91\.26\.218|192\.187\.123\.50|107\.150\.50\.82|192\.151\.150\.154|63\.141\.230\.178|38\.75\.136\.137|173\.208\.212\.130|204\.12\.241\.18|204\.12\.221\.218|198\.204\.228\.26/;`;
const newRe = String.raw`const LOWBR_HOSTS = /74\.91\.26\.218|192\.187\.123\.50|107\.150\.50\.82|38\.75\.136\.137|63\.141\.230\.178/;`;
if (!m.includes(oldRe)) { console.log('RE_NOT_FOUND'); process.exit(1); }
m = m.replace(oldRe, newRe);
fs.writeFileSync(mp, m, 'utf8');
console.log('main.js LOWBR_HOSTS narrowed');

// 2) tv_ui.html: TR_HOSTS 加入同样几个高码率 host，让 needTranscode 命中走 /tr
const hp = 'e:/Home PC/NetworkTV/tv_ui.html';
let h = fs.readFileSync(hp, 'utf8');
const anchor = 'var TR_HOSTS=["mgtv.com",';
if (!h.includes(anchor)) { console.log('TR_HOSTS_NOT_FOUND'); process.exit(1); }
const addHosts = 'var TR_HOSTS=["74.91.26.218","192.187.123.50","107.150.50.82","38.75.136.137","63.141.230.178","mgtv.com",';
h = h.replace(anchor, addHosts);
fs.writeFileSync(hp, h, 'utf8');
console.log('tv_ui.html TR_HOSTS extended');
