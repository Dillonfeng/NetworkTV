const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
const url = list.find((c) => c.name === '都市频道').streams[0];
const UAS = {
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
  short: 'Mozilla/5.0',
};
const REFS = [undefined, 'https://static.hntv.tv/', 'https://www.hntv.tv/', 'http://tv4b.hndt.com/'];
function call(h) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const r = mod.get(u, { headers: h, timeout: 10000, rejectUnauthorized: false }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
      res.on('close', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0, d: '' }); });
    r.on('error', (e) => resolve({ code: -1, d: e.code }));
  });
}
(async () => {
  for (const [un, ua] of Object.entries(UAS)) {
    for (const ref of REFS) {
      const h = { 'User-Agent': ua };
      if (ref) h.Referer = ref;
      const r = await call(h);
      console.log(un, ref || '-', '=>', r.code, (r.d || '').slice(0, 50).replace(/\n/g, ' '));
    }
  }
})();
