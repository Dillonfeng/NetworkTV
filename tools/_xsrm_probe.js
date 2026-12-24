const dns = require('dns');
const https = require('https');
const http = require('http');
dns.setServers(['223.5.5.5', '119.29.29.29']);
const hosts = ['xsrm.cn', 'www.xsrm.cn', 'api.xsrm.cn', 'h5.xsrm.cn', 'app.xsrm.cn', 'live.xsrm.cn', 'cloud.xsrm.cn', 'm.xsrm.cn', 'static.xsrm.cn'];
function probe(h) {
  return new Promise((resolve) => {
    dns.resolve4(h, (e, a) => {
      if (e || !a || !a.length) { resolve(h + ' DNS ' + (e && e.code)); return; }
      const req = http.get({ host: a[0], path: '/', headers: { Host: h, 'User-Agent': 'Mozilla/5.0' }, timeout: 6000 }, (r) => {
        let d = ''; r.on('data', (c) => d += c); r.on('end', () => resolve(h + ' -> ' + a[0] + ' HTTP ' + r.statusCode + ' ' + d.slice(0, 60).replace(/\s+/g, ' ')));
      });
      req.on('timeout', () => { req.destroy(); resolve(h + ' -> ' + a[0] + ' TIMEOUT'); });
      req.on('error', (err) => resolve(h + ' -> ' + a[0] + ' ERR ' + err.code));
    });
  });
}
(async () => { for (const h of hosts) console.log(await probe(h)); })();
