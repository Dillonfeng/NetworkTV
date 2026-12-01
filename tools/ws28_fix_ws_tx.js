const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');

const HOST = 'http://112.27.5.218:9901/tsfile/live/faacts/';
const map = [
  ['783847495','0138'],  // 江西卫视
  ['623899368','0127'],  // 江苏卫视 (HEVC->h264)
  ['630287636','0122'],  // 北京卫视
  ['962042070','0117'],  // 河北卫视
  ['738910838','0136'],  // 陕西卫视
  ['738910914','0123'],  // 重庆卫视
  ['947472506','0140'],  // 青海卫视
];

let fail = false;
for (const [oldPid, newPid] of map) {
  const oldU = `http://8.137.121.66:20241/${oldPid}`;
  const newU = `${HOST}${newPid}_1.m3u8?key=txiptv&playlive=1&authid=0`;
  let idx = s.indexOf(oldU);
  if (idx < 0) { console.log('MISS', oldPid); fail = true; continue; }
  // 校验唯一（CH 条目中旧 pid 只出现一次；TR_URLS 内 623899368 另算）
  let second = s.indexOf(oldU, idx + 1);
  s = s.slice(0, idx) + newU + s.slice(idx + oldU.length);
  console.log('OK', oldPid, '->', newPid, second < 0 ? '(unique)' : '(dup in TR_URLS, will clean)');
}

// 从 TR_URLS 移除江苏旧 URL（已换新 h264 直连）
const trOld = 'http://8.137.121.66:20241/623899368';
const trComma = `,"${trOld}"`;
if (s.includes(trComma)) {
  s = s.replace(trComma, '');
  console.log('cleaned 623899368 from TR_URLS');
}

if (!fail) fs.writeFileSync(F, s, 'utf8');
else console.log('ABORT: some pid missing, file NOT written');
