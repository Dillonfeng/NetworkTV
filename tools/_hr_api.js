// 天脉 API 域名探测：找直播/频道接口
const http = require('http');
const https = require('https');
const dns = require('dns');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Linux; Android 11; MI 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const HOST = 'mp.burst.higgses.com';
const TENANT = 'bjhrhhhxvl';

function resolve(h) { return new Promise((r) => { const t = setTimeout(() => r(null), 4000); dns.lookup(h, { all: true }, (e, a) => { clearTimeout(t); r(e || !a || !a.length ? null : a.map((x) => x.address).join(',')); }); }); }
function get(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, 'Referer': 'http://' + HOST + '/', 'Accept': '*/*' }, timeout: 10000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return get(nx, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 60000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '', body: d, final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  console.log('DNS:', await resolve(HOST));
  const base = 'http://' + HOST;
  const paths = [
    '/', '/api/', '/api/v1/', '/health',
    '/api/live?appId=' + TENANT, '/api/v1/live?appId=' + TENANT,
    '/api/channel?appId=' + TENANT, '/api/v1/channel?appId=' + TENANT,
    '/api/app/config?appId=' + TENANT, '/api/v1/app/config?appId=' + TENANT,
    '/app/' + TENANT, '/' + TENANT,
    '/api/tv?appId=' + TENANT, '/api/v1/tv/list?appId=' + TENANT,
    '/api/live/list?appId=' + TENANT, '/api/program/live?appId=' + TENANT
  ];
  for (const p of paths) {
    const r = await get(base + p);
    const body = (r.body || '').replace(/\s+/g, ' ').slice(0, 110);
    console.log(('  ' + p).padEnd(46), r.code || r.err, (r.ct || '').slice(0, 26).padEnd(26), body);
  }
})();
