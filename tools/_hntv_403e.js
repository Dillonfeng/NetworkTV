const http = require('http');
const dns = require('dns');
function call(hostip, host, path) {
  return new Promise((resolve) => {
    const r = http.get({ host: hostip, path, headers: { Host: host, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36' }, timeout: 10000 }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, h: res.headers, d: d.slice(0, 100) }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0 }); });
    r.on('error', (e) => resolve({ code: -1, e: e.code }));
  });
}
(async () => {
  const ips = await new Promise((r) => dns.resolve4('tv4b.hndt.com', (e, a) => r(a || [])));
  console.log('IP', ips.join(','));
  for (const ip of ips) {
    for (const p of ['/', '/tv/', '/live/']) {
      const r = await call(ip, 'tv4b.hndt.com', p);
      console.log(ip, p, '=>', r.code, r.e || '', JSON.stringify(r.h || {}).slice(0, 200), (r.d || '').slice(0, 40).replace(/\n/g, ' '));
    }
  }
})();
