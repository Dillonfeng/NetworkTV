const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/tv_ui.html';
const s = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const re = /var CH=\[([\s\S]*?)\];/;
const m = s.match(re);
const body = m[1];
const entries = body.split(/\n\s*\[/).slice(1);
let idx = -1;
for (const e of entries) {
  idx++;
  const url = (e.match(/"([^"]*)"/g) || []);
  // 取第6列
  const cols = e.match(/\s*"((?:[^"\\]|\\.)*)"/g).map(x=>x.slice(1,-1));
  if (!cols || cols.length < 6) continue;
  const name = cols[0], urlc = cols[5];
  if (urlc.includes('8.137.121.66:20241')) {
    const pid = urlc.split('/').pop();
    console.log(`${idx}\t${name}\t${pid}`);
  }
}
console.log('--- total entries:', idx+1);
