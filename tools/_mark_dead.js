const fs = require('fs');
let t = fs.readFileSync('tv_ui.html', 'utf8');
const bad = ['cctv5.m3u8', 'cctv5p.m3u8', 'cctv7.m3u8', 'cctv10.m3u8', 'cctv12.m3u8', 'cctv13.m3u8', 'cctv8k.m3u8'];
let changed = 0;
bad.forEach(b => {
  const target = '"http://173.208.212.130:8181/720p/' + b + '"';
  const repl = '"dead:http://173.208.212.130:8181/720p/' + b + '"';
  if (t.includes(target)) { t = t.split(target).join(repl); changed++; }
});
fs.writeFileSync('tv_ui.html', t);
console.log('marked dead:', changed, '/ 7');
const okCount = (t.split('"http://173.208.212.130:8181/720p/cctv').length - 1);
const deadCount = (t.split('"dead:http://173.208.212.130:8181/720p/cctv').length - 1);
console.log('央视可用(未标dead):', okCount, ' 标dead:', deadCount);
