// 在北斗 dex 里找 Retrofit 风格的接口路径常量（不带前导斜杠也算）
const fs = require('fs'), path = require('path');
const OUT = process.argv[2];
function walk(d, acc) { acc = acc || []; for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p, acc); else acc.push(p) } return acc }
const files = walk(OUT).filter(f => /\.dex$/i.test(f));
console.log('dex 数', files.length);
const paths = new Map();
for (const f of files) {
  const s = fs.readFileSync(f).toString('latin1');
  // 匹配独立字符串常量：可含 / 的标识符路径
  const re = /[a-zA-Z][a-zA-Z0-9_]{1,30}\/[a-zA-Z0-9_][a-zA-Z0-9_/-]{2,60}/g;
  let m;
  while ((m = re.exec(s))) {
    const v = m[0];
    if (!/live|tv|channel|video|play|zb|media|program/i.test(v)) continue;
    if (/\.(png|jpg|css|js|ttf|so|xml|html)/i.test(v)) continue;
    if (/\s/.test(v)) continue;
    paths.set(v, (paths.get(v) || 0) + 1);
  }
}
console.log('=== 候选接口路径(' + paths.size + ') ===');
[...paths.entries()].sort((a, b) => b[1] - a[1]).slice(0, 50).forEach(([v, c]) => console.log(String(c).padStart(4), v));
