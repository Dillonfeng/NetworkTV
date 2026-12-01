// 把多源写入 tv_ui.html 的 CCTV 条目
const fs = require('fs');
const P = 'tv_ui.html';
const MS = JSON.parse(fs.readFileSync('tools/_cctv_multisrc_final.json', 'utf8'));

let lines = fs.readFileSync(P, 'utf8').split(/\r?\n/);
let changed = 0;

for (const [name, srcs] of Object.entries(MS)) {
  if (!srcs || !srcs.length) continue;
  const urlVal = srcs.map(s => s.url).join('|');
  const res = srcs[0].res === '1920x1080' ? '1080p' : '720p';
  // 找 name 行
  let found = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '"' + name + '",') { found = i; break; }
  }
  if (found < 0) { console.log('❌ 未找到 ' + name); continue; }
  // 校验 i+5 是 URL 行
  const urlLine = lines[found + 5];
  if (!/^\s*"(dead:)?https?:\/\//.test(urlLine)) { console.log('❌ ' + name + ' 结构异常: ' + urlLine); continue; }
  lines[found + 5] = '  "' + urlVal + '"';
  // 分辨率行 i+3
  if (/^\s*"\d{3,4}p",\s*$/.test(lines[found + 3])) lines[found + 3] = '  "' + res + '",';
  changed++;
}
fs.writeFileSync(P, lines.join('\r\n'), 'utf8');
console.log('已更新 ' + changed + ' 台');
