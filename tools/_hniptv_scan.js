// 扫 河南 IPTV 节点(124.90.45.52:9901) 的 txiptv 频道索引
const http = require('http');
const fs = require('fs');
function probe(n) {
  const path = '/tsfile/live/' + String(n).padStart(4, '0') + '_1.m3u8?key=txiptv';
  return new Promise((resolve) => {
    const r = http.get({ host: '124.90.45.52', port: 9901, path, timeout: 6000, headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let d = ''; res.on('data', (c) => d += c);
      res.on('end', () => resolve({ n, code: res.statusCode, len: res.headers['content-length'] || 0, ok: res.statusCode === 200 && /#EXTM3U/.test(d) }));
      res.on('error', () => resolve({ n, code: 0 }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ n, code: 0 }); });
    r.on('error', () => resolve({ n, code: -1 }));
  });
}
async function mapLimit(items, limit, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (true) { const k = i++; if (k >= items.length) return; out[k] = await fn(items[k]); }
  }));
  return out;
}
(async () => {
  const from = +(process.argv[2] || 1), to = +(process.argv[3] || 999);
  const ns = []; for (let i = from; i <= to; i++) ns.push(i);
  const res = await mapLimit(ns, 16, probe);
  const live = res.filter((r) => r.ok).map((r) => r.n);
  fs.writeFileSync('E:/Home PC/NetworkTV/tools/_hniptv_live.json', JSON.stringify(live), 'utf8');
  console.log('探 ' + ns.length + ' 个索引，活着 ' + live.length + '：' + live.map((n) => String(n).padStart(4, '0')).join(' '));
})();
