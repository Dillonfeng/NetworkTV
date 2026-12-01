const fs = require('fs');
const s = fs.readFileSync('tv_ui.html', 'utf8');
const lines = s.split(/\r?\n/);
console.log('lines', lines.length);
let c1 = 0, c2 = 0;
for (const line of lines) {
  const t = line.trim();
  if (t.indexOf('CCTV-1') >= 0) {
    c1++;
    if (c1 <= 3) console.log('HIT [' + t + '] codes=' + Array.from(t.slice(0, 9)).map(ch => ch.charCodeAt(0)).join(','));
  }
  if (t.startsWith('"CCTV-') && t.endsWith('",')) c2++;
}
console.log('contains CCTV-1 的行:', c1);
console.log('严格匹配 name 行:', c2);
