// 查优质 host 覆盖了哪些 CCTV 频道 + 多轮稳定性
const fs = require('fs');
const all = JSON.parse(fs.readFileSync('E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json', 'utf8'));
const hosts = ['piccpndali.v.myalicdn.com', '198.204.228.26', '74.91.26.218', '192.151.150.154', '63.141.230.178', '38.75.136.137'];
for (const h of hosts) {
  const list = all.filter(e => (e.stream_url || '').includes(h));
  const names = {};
  list.forEach(e => { const n = (e.name || '?').trim(); names[n] = (names[n] || 0) + 1; });
  console.log('\n===== ' + h + ' (' + list.length + ' 条) =====');
  console.log(Object.keys(names).sort().join(' | '));
}
