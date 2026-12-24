const fs = require('fs');
const s = fs.readFileSync('E:/Home PC/NetworkTV/tools/_kds.js', 'utf8');
const api = [...new Set((s.match(/["'`](\/api\/[a-zA-Z0-9_\-./]+)/g) || []).map((x) => x.slice(1)))];
console.log('API 路径', api.length);
console.log(api.slice(0, 40).join('\n'));
for (const k of ['m3u8', 'playUrl', 'liveUrl', 'channelId', 'tvId', 'roomId', 'stream']) {
  const idx = s.indexOf(k);
  console.log('\n== ' + k + ' @' + idx + ' ==');
  if (idx > 0) console.log(s.slice(Math.max(0, idx - 200), idx + 200).replace(/\s+/g, ' '));
}
