const fs = require('fs');
const l = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
const want = ['CCTV-1', 'CCTV-3', 'CCTV-5', 'CCTV-5+', 'CCTV-6'];
for (let i = 0; i < l.length; i++) {
  const t = l[i].trim();
  if (!t.startsWith('"CCTV-') || !t.endsWith('",')) continue;
  const n = t.slice(1, -2);
  if (!/^CCTV-[0-9+]+$/.test(n)) continue;
  if (want.indexOf(n) < 0) continue;
  console.log(n + ' => ' + l[i + 5].trim());
}
