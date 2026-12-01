const http = require('http');
const host = 'http://112.27.5.218:9901/tsfile/live/faacts/';
function get(url) {
  return new Promise(res => {
    const req = http.get(url, { timeout: 5000 }, r => {
      let bytes = 0; let body = '';
      r.on('data', d => { bytes += d.length; body += d; });
      r.on('end', () => res({ status: r.statusCode, bytes, body }));
    });
    req.on('timeout', () => { req.destroy(); res({ timeout: true }); });
    req.on('error', e => res({ error: e.message }));
  });
}
async function one(n) {
  const pid = String(n).padStart(4, '0');
  const u = `${host}${pid}_1.m3u8?key=txiptv&playlive=1&authid=0`;
  const r = await get(u);
  const seg = r.body ? r.body.split(/\r?\n/).find(l => l && !l.startsWith('#')) : null;
  if (r.status === 200 && seg) {
    const segUrl = new URL(seg, u).href;
    const s = await get(segUrl);
    return `${pid}\tOK\tseg=${s.bytes || s.error || s.timeout}`;
  }
  return `${pid}\t-- ${r.status || r.error || r.timeout}`;
}
(async () => {
  const N = 20, out = [];
  for (let i = 151; i <= 200; i += N) {
    const batch = [];
    for (let j = i; j < i + N && j <= 200; j++) batch.push(one(j).then(x => out.push(x)));
    await Promise.all(batch);
  }
  out.sort();
  out.forEach(l => console.log(l));
})();
