// 从应用宝详情页找 APK 直链（imtt.dd.qq.com）
const https = require('https');
const http = require('http');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const MobileUA = 'Mozilla/5.0 (Linux; Android 11; MI 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

function get(u, headers, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: Object.assign({ 'User-Agent': UA, 'Accept-Language': 'zh-CN' }, headers || {}), timeout: 15000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return get(nx, headers, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 900000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d, final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const pkg = 'com.tenma.ventures.bjhrhhhxvl';
  const pages = [
    'https://sj.qq.com/appdetail/' + pkg,
    'https://a.app.qq.com/o/simple.jsp?pkgname=' + pkg
  ];
  for (const p of pages) {
    const r = await get(p, {});
    if (r.err) { console.log(p, 'ERR', r.err); continue; }
    const b = r.body || '';
    console.log('==', p, 'HTTP', r.code, 'bytes', b.length, 'final', r.final);
    const apk = b.match(/https?:\/\/[^"'\s\\]{0,120}\.apk[^"'\s\\]{0,60}/gi) || [];
    const imtt = b.match(/https?:\/\/imtt[^"'\s\\]{0,140}/gi) || [];
    const ver = b.match(/"(?:versionName|version_name|apkUrl|downloadUrl|url)"\s*:\s*"([^"]{1,160})"/gi) || [];
    console.log('  apk 链接:', [...new Set(apk)].slice(0, 5).join('\n   '));
    console.log('  imtt:', [...new Set(imtt)].slice(0, 5).join('\n   '));
    console.log('  字段:', [...new Set(ver)].slice(0, 8).join(' | '));
  }
})();
