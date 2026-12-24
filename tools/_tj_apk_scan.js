// 扫津云解包产物：找 wisetv/TJIPTV/secret/m3u8 等
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2];
const KW = ['wisetv', 'TJIPTV', 'm3u8', 'timestamp=', 'secret=', 'enorth.com', 'jinyun', 'zhibo'];
function walk(d, acc) {
  acc = acc || [];
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p, acc); else acc.push(p);
  }
  return acc;
}
const files = walk(OUT);
console.log('文件', files.length, '| dex:', files.filter((f) => /\.dex$/i.test(f)).length);
const dex = files.filter((f) => /\.dex$/i.test(f));
dex.forEach((f) => console.log('  dex:', path.basename(f), fs.statSync(f).size));

const hits = [];
for (const f of files) {
  const st = fs.statSync(f);
  if (st.size > 40 * 1024 * 1024) continue;
  let s;
  try { s = fs.readFileSync(f).toString('latin1'); } catch (e) { continue; }
  for (const k of KW) {
    let i = s.indexOf(k), c = 0;
    while (i >= 0 && c < 6) {
      const seg = s.slice(Math.max(0, i - 110), i + 150).replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
      hits.push({ file: path.basename(f), kw: k, seg });
      i = s.indexOf(k, i + 1); c++;
    }
  }
}
console.log('命中片段', hits.length);
// 优先展示含 http 的
const withUrl = hits.filter((h) => /https?:\/\//.test(h.seg));
console.log('=== 含 URL 的命中(' + withUrl.length + ') ===');
withUrl.slice(0, 30).forEach((h) => console.log('[' + h.kw + '|' + h.file.slice(0, 22) + ']', h.seg.slice(0, 190)));
console.log('=== 其余(前15) ===');
hits.filter((h) => !/https?:\/\//.test(h.seg)).slice(0, 15).forEach((h) => console.log('[' + h.kw + '|' + h.file.slice(0, 22) + ']', h.seg.slice(0, 150)));
