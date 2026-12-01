// 把江苏移动国内源按映射插入各频道首位
const fs = require('fs');
const HTML = 'tv_ui.html';
const BASE = 'http://221.226.51.220:50081/newlive/live/hls/';
const MAP = {
  'CCTV-1': 1, 'CCTV-4': 4, 'CCTV-5': 5, 'CCTV-5+': 6,
  'CCTV-6': 7, 'CCTV-7': 8, 'CCTV-8': 9, 'CCTV-9': 10
};
function parseChannels() {
  const lines = fs.readFileSync(HTML, 'utf8').split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith('"CCTV-') || !t.endsWith('",')) continue;
    const name = t.slice(1, -2);
    if (!/^CCTV-[0-9+]+$/.test(name)) continue;
    const ul = (lines[i + 5] || '').trim();
    if (!ul.endsWith('"')) continue;
    const raw = ul.slice(1, ul.endsWith('",') ? -2 : -1);
    out.push({ name, raw, lineNo: i + 5 });
  }
  return out;
}
const lines = fs.readFileSync(HTML, 'utf8').split(/\r?\n/);
let n = 0;
for (const ch of parseChannels()) {
  const idx = MAP[ch.name];
  if (!idx) continue;
  const cn = BASE + idx + '/live.m3u8';
  let urls = ch.raw.replace(/^dead:/, '').split('|').filter(u => /^https?:\/\//.test(u));
  urls = urls.filter(u => u !== cn);
  urls.unshift(cn);
  if (urls.length > 3) urls = urls.slice(0, 3);
  const has = lines[ch.lineNo].trim().endsWith('",');
  lines[ch.lineNo] = '  "' + urls.join('|') + '"' + (has ? ',' : '');
  console.log(ch.name + ' -> ' + urls.length + ' 源，首选 hls/' + idx);
  n++;
}
fs.writeFileSync(HTML, lines.join('\r\n'), 'utf8');
console.log('已写入 ' + n + ' 台');
