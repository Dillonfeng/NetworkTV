// 应用宝老版详情页（服务端渲染，含下载直链）
const https = require('https');
const http = require('http');
const { URL } = require('url');
const PKG = 'com.tenma.ventures.bjhrhhhxvl';
const UA = 'Mozilla/5.0 (Linux; Android 11; MI 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
function get(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    rq = lib.get(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN' }, timeout: 15000, rejectUnauthorized: false }, (r) => {
      if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 4) {
        r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
        return get(nx, depth + 1).then(fin);
      }
      let d = ''; r.setEncoding('utf8');
      r.on('data', (c) => { if (d.length < 1200000) d += c; });
      r.on('end', () => fin({ code: r.statusCode, body: d, final: u }));
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const urls = [
    'https://android.myapp.com/myapp/detail.htm?apkName=' + PKG,
    'http://android.myapp.com/myapp/detail.htm?apkName=' + PKG,
    'https://a.app.qq.com/o/simple.jsp?pkgname=' + PKG + '&android_schema=',
    'https://upage.html5.qq.com/api/app/detail?packagename=' + PKG
  ];
  for (const u of urls) {
    const r = await get(u);
    if (r.err) { console.log(String(u).slice(0, 70), 'ERR', r.err); continue; }
    const b = r.body || '';
    const apk = (b.match(/https?:\/\/[^"'\s\\]{4,160}\.apk[^"'\s\\]{0,80}/gi) || []).filter((x) => !/qqdownloader/i.test(x));
    console.log('==', String(u).slice(0, 70), 'HTTP', r.code, 'bytes', b.length);
    if (apk.length) console.log('   APK:', [...new Set(apk)].slice(0, 4).join('\n        '));
    else {
      const kw = b.match(/(apkUrl|downUrl|downloadUrl|"url"\s*:\s*"https?[^"]{0,120})/gi) || [];
      console.log('   字段:', [...new Set(kw)].slice(0, 5).join(' | ').slice(0, 260));
      console.log('   片段:', b.replace(/\s+/g, ' ').slice(0, 260));
    }
  }
})();
