// 在咪咕 contId 段内扫描 CETV3（返回的地址里会带 /kailu/cetv3/ 路径）
const http = require('http');
const https = require('https');
const [from, to] = [Number(process.argv[2] || 923287150), Number(process.argv[3] || 923287400)];
const P = 12;
const hits = [];
function one(pid) {
  return new Promise((res) => {
    const req = http.get('http://127.0.0.1:8321/migu?pid=' + pid, { timeout: 12000 }, (r) => {
      let d = '';
      r.on('data', (c) => { d += c; if (d.length > 6000) r.destroy(); });
      r.on('end', () => {
        const m = d.match(/kailu%2F([a-z0-9_-]+)%2F/);
        if (m && /cetv|jiaoyu|edu/i.test(m[1])) { hits.push(pid + ' -> ' + m[1]); console.log('[hit]', pid, m[1]); }
        res();
      });
    });
    req.on('error', () => res());
    req.on('timeout', () => { req.destroy(); res(); });
  });
}
(async () => {
  const pids = [];
  for (let p = from; p <= to; p++) pids.push(p);
  let i = 0;
  await Promise.all(Array.from({ length: P }, async () => {
    while (i < pids.length) { const p = pids[i++]; await one(p); }
  }));
  console.log('[done] hits=' + hits.length);
  hits.forEach(h => console.log(h));
  process.exit(0);
})();
