// 扫描 dxhmt(河南大象融媒 SRS) 的 /tv/<id>-1.m3u8，找出所有在播 id
const http = require('http');
const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(id, timeout) {
  return new Promise((resolve) => {
    const r = http.get('http://tvpull.dxhmt.cn:9081/tv/' + id + '-1.m3u8', { headers: { 'User-Agent': UA }, timeout: timeout || 5000 }, (res) => {
      const chunks = []; let done = false;
      const fin = () => { if (done) return; done = true; resolve({ id, code: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }); };
      res.on('data', (c) => chunks.push(c));
      res.on('end', fin); res.on('close', fin); res.on('error', fin);
    });
    r.on('timeout', () => { r.destroy(); resolve({ id, code: 0, body: '' }); });
    r.on('error', () => resolve({ id, code: -1, body: '' }));
  });
}
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (true) { const k = i++; if (k >= items.length) return; out[k] = await fn(items[k]); }
  }));
  return out;
}
(async () => {
  const from = +(process.argv[2] || 10000), to = +(process.argv[3] || 11999);
  const ids = []; for (let i = from; i <= to; i++) ids.push(i);
  const t0 = Date.now();
  const res = await mapLimit(ids, 12, (id) => get(id));
  const live = res.filter((r) => r.code === 200 && /^#EXTM3U/.test(r.body.trim()));
  const out = live.map((r) => ({ id: r.id, segs: (r.body.match(/#EXTINF/g) || []).length, seq: (/MEDIA-SEQUENCE:(\d+)/.exec(r.body) || [])[1] || '', last: (r.body.trim().split(/\r?\n/).filter((l) => l && !l.startsWith('#')).pop() || '') }));
  fs.writeFileSync('E:/Home PC/NetworkTV/tools/_dxhmt_live.json', JSON.stringify(out, null, 1), 'utf8');
  console.log('扫描', ids.length, '个 id，耗时', ((Date.now() - t0) / 1000).toFixed(1) + 's，在播', out.length, '个');
  console.log(out.map((o) => o.id + '(' + o.segs + '片)').join(' '));
})();
