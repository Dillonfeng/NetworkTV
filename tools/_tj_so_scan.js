// 在津云 so/lib 里搜万视达签名相关字符串
const fs = require('fs');
const path = require('path');
const OUT = process.argv[2];
function walk(d, acc) {
  acc = acc || [];
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p, acc); else acc.push(p);
  }
  return acc;
}
const files = walk(OUT);
const big = files.filter((f) => /\.(so|dex|bin|dat|jar)$/i.test(f) || fs.statSync(f).size > 500000);
console.log('大文件', big.length);
big.sort((a, b) => fs.statSync(b).size - fs.statSync(a).size).slice(0, 8).forEach((f) => console.log('  ', fs.statSync(f).size, path.basename(f)));
const KW = ['wisetv', 'tvl.tjyun', 'TJIPTV', 'mntv', 'appSecret', 'app_secret'];
for (const f of big) {
  let buf;
  try { buf = fs.readFileSync(f); } catch (e) { continue; }
  const s = buf.toString('latin1');
  for (const k of KW) {
    let i = s.indexOf(k), c = 0;
    while (i >= 0 && c < 4) {
      const seg = s.slice(Math.max(0, i - 100), i + 140).replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
      if (seg.length > 20) console.log('[' + k + '|' + path.basename(f).slice(0, 18) + ']', seg.slice(0, 180));
      i = s.indexOf(k, i + 1); c++;
    }
  }
}
