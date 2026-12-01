const fs = require('fs');
const all = JSON.parse(fs.readFileSync('E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json', 'utf8'));
for (const h of ['198.204.228.26', '74.91.26.218', '192.151.150.154', '63.141.230.178', '38.75.136.137']) {
  const hits = all.filter(e => (e.stream_url || '').includes(h) && /CCTV[\s\-_]?(1|3|5|13)($|[^0-9])/i.test(e.name || ''));
  console.log('\n===== ' + h + ' =====');
  hits.slice(0, 8).forEach(e => console.log('  ' + e.name + '\n     ' + e.stream_url));
}
