// 拿津云 APK 直链（应用宝老接口）
const https = require('https');
const http = require('http');
const { URL } = require('url');
const PKG = 'cn.com.enorth.jinyun';
const UA = 'Mozilla/5.0 (Linux; Android 11; MI 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
function get(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    rq = lib.get(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN' }, timeout: 20000, rejectUnauthorized: false }, (r) => {
      if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 4) {
        r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
        return get(nx, depth + 1).then(fin);
      }
      let d = ''; r.setEncoding('utf8');
      r.on('data', (c) => { if (d.length < 1500000) d += c; });
      r.on('end', () => fin({ code: r.statusCode, body: d, final: u }));
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const urls = [
    'https://a.app.qq.com/o/simple.jsp?pkgname=' + PKG,
    'http://a.app.qq.com/o/simple.jsp?pkgname=' + PKG
  ];
  for (const u of urls) {
    const r = await get(u);
    if (r.err) { console.log('ERR', r.err); continue; }
    const b = r.body || '';
    const apk = (b.match(/https?:\/\/[^"'\s\\<>]{4,200}\.apk[^"'\s\\<>]{0,90}/gi) || []).filter((x) => !/qqdownloader/i.test(x));
    console.log('==', u.slice(0, 50), 'HTTP', r.code, 'bytes', b.length);
    if (apk.length) { console.log('APK:', [...new Set(apk)].slice(0, 3).join('\n')); break; }
    const kw = b.match(/(apkUrl|downUrl|fsname)[^,}"]{0,140}/gi) || [];
    console.log('字段:', [...new Set(kw)].slice(0, 5).join(' | ').slice(0, 300));
  }
})();
