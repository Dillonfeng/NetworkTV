const fs = require('fs');
const http = require('http');
const dns = require('dns');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
const du = list.find((c) => c.name === '都市频道').streams[0];
const ip = '157.148.118.147';
function call(path, host) {
  return new Promise((resolve) => {
    const r = http.get({ host: ip, path, headers: { Host: host, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36' }, timeout: 12000 }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d, h: res.headers }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0, d: '' }); });
    r.on('error', (e) => resolve({ code: -1, d: e.code }));
  });
}
(async () => {
  const u = new URL(du);
  const full = u.pathname + u.search;
  const noq = u.pathname;
  for (const [n, p] of [['带token', full], ['无token', noq]]) {
    const r = await call(p, u.host);
    console.log(n, '=>', r.code, (r.d || '').slice(0, 70).replace(/\n/g, ' '), r.h && r.h['server']);
  }
})();
