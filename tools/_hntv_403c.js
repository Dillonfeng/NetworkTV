const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
const du = list.find((c) => c.name === '都市频道').streams[0];
const base = du.split('?')[0];
const hash = /tokenhash=([^&]+)/.exec(du)[1];
const st = /tokenstarttime=(\d+)/.exec(du)[1];
const et = /tokenendtime=(\d+)/.exec(du)[1];
const tests = [
  ['无参', base],
  ['只tokenhash', base + '?tokenhash=' + hash],
  ['仅start', base + '?tokenstarttime=' + st],
  ['start+end', base + '?tokenstarttime=' + st + '&tokenendtime=' + et],
  ['hash+start', base + '?tokenhash=' + hash + '&tokenstarttime=' + st],
  ['全参顺序换', base + '?tokenstarttime=' + st + '&tokenendtime=' + et + '&tokenhash=' + hash],
];
function call(u) {
  return new Promise((resolve) => {
    const uu = new URL(u);
    const mod = uu.protocol === 'https:' ? https : http;
    const r = mod.get(uu, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36' }, timeout: 12000 }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0, d: '' }); });
    r.on('error', (e) => resolve({ code: -1, d: e.code }));
  });
}
(async () => {
  console.log('当前 token 窗口', new Date(st * 1000).toISOString(), '→', new Date(et * 1000).toISOString(), 'now', new Date().toISOString());
  for (const [n, u] of tests) {
    const r = await call(u);
    console.log(n, '=>', r.code, (r.d || '').slice(0, 60).replace(/\n/g, ' '));
  }
})();
