// 1) 天脉(tenma)平台域名/接口探测  2) 怀柔APK 直链可用性
const dns = require('dns');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function resolve(h) {
  return new Promise((r) => { const t = setTimeout(() => r(null), 4000); dns.lookup(h, { all: true }, (e, a) => { clearTimeout(t); r(e || !a || !a.length ? null : a.map((x) => x.address).join(',')); }); });
}
function req(u, opt) {
  opt = opt || {};
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.request(u, {
        method: opt.method || 'GET',
        headers: Object.assign({ 'User-Agent': UA }, opt.headers || {}),
        timeout: opt.timeout || 10000, rejectUnauthorized: false
      }, (r) => {
        if (opt.method === 'HEAD') { r.resume(); return fin({ code: r.statusCode, ct: r.headers['content-type'] || '', len: r.headers['content-length'] || '', loc: r.headers.location || '' }); }
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location) { r.resume(); return fin({ code: r.statusCode, loc: r.headers.location }); }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 3000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '', body: d.replace(/\s+/g, ' ').slice(0, 200) }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
    rq.end();
  });
}
(async () => {
  console.log('=== A. 天脉平台域名 ===');
  const hosts = ['tenma.cn', 'www.tenma.cn', 'api.tenma.cn', 'h5.tenma.cn', 'live.tenma.cn',
    'bjhr.tenma.cn', 'bjhrtv.tenma.cn', 'huairou.tenma.cn', 'app.tenma.cn', 'static.tenma.cn',
    'tenmaventures.com', 'www.tenmaventures.com'];
  for (const h of hosts) {
    const ip = await resolve(h);
    if (!ip) { console.log((h + '                        ').slice(0, 26), 'NX'); continue; }
    const r = await req('http://' + h + '/');
    console.log((h + '                        ').slice(0, 26), ip.padEnd(16), 'HTTP', r.code || r.err, (r.loc || r.ct || '').slice(0, 40));
  }

  console.log('=== B. 怀柔 APK 直链 ===');
  const apks = [
    'https://d.apkpure.com/b/APK/com.tenma.ventures.bjhrhhhxvl?version=latest',
    'https://apkpure.com/cn/%E5%8C%97%E4%BA%AC%E6%80%80%E6%9F%94/com.tenma.ventures.bjhrhhhxvl',
    'https://a.app.qq.com/o/simple.jsp?pkgname=com.tenma.ventures.bjhrhhhxvl',
    'https://apkcombo.app/downloader/#package=com.tenma.ventures.bjhrhhhxvl'
  ];
  for (const u of apks) {
    const r = await req(u, { method: 'HEAD', timeout: 12000 });
    console.log((u.slice(0, 60) + '                                   ').slice(0, 62), '->', JSON.stringify(r));
  }
})();
