// 搜 dex 里 cloud/apis 的完整接口路径
const fs = require('fs'), path = require('path');
const OUT = process.argv[2];
const files = fs.readdirSync(OUT).filter(f => f.endsWith('.dex')).map(f => path.join(OUT, f));
const found = new Set();
for (const f of files) {
  const s = fs.readFileSync(f).toString('latin1');
  for (const kw of ['cloud/apis', 'apis/']) {
    let i = s.indexOf(kw), c = 0;
    while (i >= 0 && c < 30) {
      const after = s.slice(i + kw.length, i + kw.length + 70);
      const p = (after.match(/^[a-zA-Z0-9._\-/?=&%]{1,60}/) || [''])[0];
      if (p) found.add(kw + p);
      i = s.indexOf(kw, i + 1); c++;
    }
  }
}
console.log('=== 接口路径(' + found.size + ') ===');
[...found].slice(0, 50).forEach(x => console.log('  ', x));
