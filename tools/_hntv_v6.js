const http = require('http');
const dns = require('dns');
dns.setServers(['223.5.5.5']);
const fs = require('fs');
const u = new URL(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_url.txt', 'utf8').trim());
function call(ip) {
  return new Promise((resolve) => {
    const r = http.get({ host: ip, family: 6, path: u.pathname + u.search, headers: { Host: u.host, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36' }, timeout: 12000 }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0 }); });
    r.on('error', (e) => resolve({ code: -1, e: e.code }));
  });
}
(async () => {
  const ips = await new Promise((r) => dns.resolve6('tv4b.hndt.com', (e, a) => r(a || [])));
  for (const ip of ips) {
    const r = await call(ip);
    console.log(ip, '=>', r.code, (r.d || '').slice(0, 60).replace(/\n/g, ' '));
  }
})();
