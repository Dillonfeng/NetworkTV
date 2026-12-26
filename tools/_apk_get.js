// 通用：从应用宝老接口拿 APK 直链  用法: node tools/_apk_get.js <packageName>
const https = require('https'), http = require('http'), { URL } = require('url');
const PKG = process.argv[2];
const UA = 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36';
function get(u, depth) {
  depth = depth || 0;
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN' }, timeout: 20000, rejectUnauthorized: false }, r => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 4) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString() } catch (e) { return fin({ err: 'badloc' }) }
          return get(nx, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', c => { if (d.length < 1500000) d += c });
        r.on('end', () => fin({ code: r.statusCode, body: d, final: u }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  if (!PKG) { console.log('用法: node tools/_apk_get.js <packageName>'); return }
  const r = await get('https://a.app.qq.com/o/simple.jsp?pkgname=' + PKG);
  if (r.err) { console.log('ERR', r.err); return }
  const apk = (r.body.match(/https?:\/\/[^"'\s\\<>]{4,200}\.apk[^"'\s\\<>]{0,90}/gi) || []).filter(x => !/qqdownloader/i.test(x));
  if (apk.length) console.log([...new Set(apk)][0]);
  else console.log('未找到直链 HTTP', r.code, 'bytes', (r.body || '').length);
})();
