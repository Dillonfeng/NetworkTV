// 网络基线探测：区分「链路拦截(RST/超时)」与「源侧 4xx」，避免把网关问题当成源失效
const tls = require('tls'); const https = require('https'); const dns = require('dns');
const HOSTS = process.argv.slice(2);
function tlsProbe(host) {
  return new Promise(res => {
    const t0 = Date.now();
    const s = tls.connect({ host, port: 443, servername: host, timeout: 8000, rejectUnauthorized: false });
    s.on('secureConnect', () => {
      const c = s.getPeerCertificate() || {};
      s.end();
      res({ tls: 'ok', ms: Date.now() - t0, issuer: (c.issuer && (c.issuer.O || c.issuer.CN)) || '' });
    });
    s.on('error', e => res({ tls: 'fail', ms: Date.now() - t0, err: e.code || e.message }));
    s.on('timeout', () => { s.destroy(); res({ tls: 'fail', ms: Date.now() - t0, err: 'TLS_TIMEOUT' }); });
  });
}
function headProbe(host) {
  return new Promise(res => {
    const req = https.request({ host, port: 443, path: '/', method: 'HEAD', timeout: 8000, rejectUnauthorized: false, headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126' } }, r => { res({ code: r.statusCode, server: r.headers.server || '' }); r.resume(); });
    req.on('error', e => res({ code: 0, err: e.code || e.message }));
    req.on('timeout', () => { req.destroy(); res({ code: 0, err: 'HTTP_TIMEOUT' }); });
    req.end();
  });
}
(async () => {
  const rows = [];
  for (const h of HOSTS) {
    const ip = await new Promise(r => dns.lookup(h, { all: true }, (e, a) => r(e ? [] : a)));
    const v4 = ip.filter(x => x.family === 4).map(x => x.address)[0] || '-';
    const v6 = ip.some(x => x.family === 6) ? 'Y' : 'N';
    const t = await tlsProbe(h);
    const hh = t.tls === 'ok' ? await headProbe(h) : { code: '-', server: '' };
    const verdict = t.tls !== 'ok' ? '不可达(' + t.err + ')' : (hh.code >= 400 ? '源侧HTTP' + hh.code : 'OK');
    rows.push({ h, v4, v6, tls: t.tls, ms: t.ms, issuer: t.issuer, code: hh.code, server: hh.server, verdict });
  }
  const pad = (s, n) => String(s).padEnd(n);
  console.log(pad('HOST', 34) + pad('IPv4', 17) + pad('IPv6', 5) + pad('TLS', 5) + pad('ms', 6) + pad('HTTP', 5) + pad('判定', 26) + '服务器');
  for (const r of rows) console.log(pad(r.h, 34) + pad(r.v4, 17) + pad(r.v6, 5) + pad(r.tls, 5) + pad(r.ms, 6) + pad(r.code, 5) + pad(r.verdict, 26) + r.server);
})();