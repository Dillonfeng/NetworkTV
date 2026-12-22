const fs = require('fs');
const P = 'E:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(P, 'utf8');
const EOL = s.includes('\r\n') ? '\r\n' : '\n';
if (s.includes('/hntv?n=')) { console.log('已存在 hntv 条目，跳过'); process.exit(0); }

const list = [
  ['河南都市', '都市频道'],
  ['河南民生', '民生频道'],
  ['河南法治', '法治频道'],
  ['河南公共', '公共频道'],
  ['河南乡村', '河南乡村频道'],
  ['河南电视剧', '电视剧频道'],
  ['河南新闻', '新闻频道'],
  ['梨园频道', '梨园频道'],
  ['文物宝库', '文物宝库'],
  ['武术世界', '武术频道'],
  ['国学频道', '国学频道'],
  ['欢腾购物', '欢腾购物'],
];
const url = 'http://127.0.0.1:8321/hntv?n=';
const entries = list.map(([name, n]) => [
  '[',
  '  "' + name + '",',
  '  "",',
  '  "河南",',
  '  "1080p",',
  '  "HD",',
  '  "' + url + n + '"',
  '],',
].join(EOL)).join(EOL);

// 在 CH 数组结尾的 "];" 前插入
const lines = s.split(EOL);
let end = -1;
for (let i = 200; i < lines.length && i < 12000; i++) { if (lines[i] === '];') { end = i; break; } }
if (end < 0) throw new Error('找不到 CH 结束行');
lines.splice(end, 0, entries.split(EOL).join(''));
let out = lines.join(EOL);

// 河南卫视：把大象网 1080p 源放到第一位，原源保留作兜底
const oldHN = '"http://124.90.45.52:9901/tsfile/live/0113_1.m3u8?key=txiptv&playlive=1&authid=0|';
if (!out.includes(oldHN)) throw new Error('找不到河南卫视首源');
out = out.replace(oldHN, '"http://127.0.0.1:8321/hntv?n=' + encodeURIComponent('河南卫视') + '|' + oldHN.slice(1));

fs.writeFileSync(P, out, 'utf8');
console.log('已插入 12 条省级台，并升级河南卫视首源');
