const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
const du = list.find((c) => c.name === '都市频道').streams[0];
const ly = list.find((c) => c.name === '梨园频道').streams[0];
const tests = [
  ['http原样', du],
  ['https改写', du.replace('http://', 'https://')],
  ['梨园tx', ly],
  ['梨园去token', ly.split('?')[0] + '?' + ly.split('?')[1].split('?tokenendtime')[0]],
];
function call(u, h) {
  return new Promise((resolve) => {
    const uu = new URL(u);
    const mod = uu.protocol === 'https:' ? https : http;
    const r = mod.get(uu, { headers: h, timeout: 12000, rejectUnauthorized: false }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0, d: '' }); });
    r.on('error', (e) => resolve({ code: -1, d: e.code }));
  });
}
(async () => {
  for (const [n, u] of tests) {
    const r = await call(u, { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36', Referer: 'https://static.hntv.tv/' });
    console.log(n, '=>', r.code, (r.d || '').slice(0, 80).replace(/\n/g, ' '));
  }
})();
