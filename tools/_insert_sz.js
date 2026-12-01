// 在 tv_ui.html 广州新闻后插入深圳频道
const fs = require('fs');
const p = 'e:\\Home PC\\NetworkTV\\tv_ui.html';
let s = fs.readFileSync(p, 'utf8');

const ANCHOR = '"嘉峪关综合"';
const SHENZHEN = `[
  "深圳都市频道",
  "",
  "广东",
  "1080p",
  "HD",
  "http://127.0.0.1:8321/sz?c=%E9%83%BD%E5%B8%82%E9%A2%91%E9%81%93"
],
[
  "深圳电视剧频道",
  "",
  "广东",
  "1080p",
  "HD",
  "http://127.0.0.1:8321/sz?c=%E7%94%B5%E8%A7%86%E5%89%A7%E9%A2%91%E9%81%93"
],
[
  "深圳少儿频道",
  "",
  "广东",
  "1080p",
  "HD",
  "http://127.0.0.1:8321/sz?c=%E5%B0%91%E5%84%BF%E9%A2%91%E9%81%93"
],
`;

if (s.includes('深圳都市频道')) {
  console.log('already inserted');
  process.exit(0);
}

const idx = s.indexOf(ANCHOR);
if (idx < 0) { console.log('anchor not found'); process.exit(1); }
s = s.slice(0, idx) + SHENZHEN + s.slice(idx);
fs.writeFileSync(p, s, 'utf8');
console.log('inserted at index ' + idx);
