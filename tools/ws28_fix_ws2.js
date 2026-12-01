const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const HOST = 'http://183.237.95.108:9901/tsfile/live/';
const map = [
  ['630291707','1056'],  // 辽宁卫视
  ['961023778','1040'],  // 三沙卫视
];
let fail = false;
for (const [oldPid, newPid] of map) {
  const oldU = `http://8.137.121.66:20241/${oldPid}`;
  const newU = `${HOST}${newPid}_1.m3u8?key=txiptv&playlive=1&authid=0`;
  const idx = s.indexOf(oldU);
  if (idx < 0) { console.log('MISS', oldPid); fail = true; continue; }
  s = s.slice(0, idx) + newU + s.slice(idx + oldU.length);
  console.log('OK', oldPid, '->', newPid);
}
// 清理 TR_URLS 中旧辽宁
const trOld = 'http://8.137.121.66:20241/630291707';
const trComma = `,"${trOld}"`;
if (s.includes(trComma)) { s = s.replace(trComma, ''); console.log('cleaned 630291707 from TR_URLS'); }
if (!fail) fs.writeFileSync(F, s, 'utf8');
else console.log('ABORT, file NOT written');
