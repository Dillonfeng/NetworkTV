// 宽松搜北斗 dex：所有含 live/tv 的短字符串常量
const fs = require('fs'), path = require('path');
const OUT = process.argv[2];
const dexes = fs.readdirSync(OUT).filter(f => /\.dex$/.test(f)).map(f => path.join(OUT, f));
const found = new Map();
for (const f of dexes) {
  const s = fs.readFileSync(f).toString('latin1');
  // dex 字符串池：短常量通常被 0x00 包围
  const re = /[\x00-\x08\x0b-\x1f]([ -~]{4,45})[\x00-\x08\x0b-\x1f]/g;
  let m;
  while ((m = re.exec(s))) {
    const v = m[1].trim();
    if (!/live|Live|LIVE/.test(v)) continue;
    if (/^L[a-z]/.test(v)) continue;
    found.set(v, (found.get(v) || 0) + 1);
  }
}
console.log('=== 含 live 的常量(' + found.size + ') ===');
[...found.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60).forEach(([v, c]) => console.log(String(c).padStart(3), JSON.stringify(v)));
