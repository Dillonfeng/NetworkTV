// 多商店找怀柔 APK：小米商店 / 豌豆荚 / 应用汇，目标是 xxx.apk 直链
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
      rq = lib.get(u, { headers: Object.assign({ 'User-Agent': MobileUA, 'Accept-Language': 'zh-CN' }, headers || {}), timeout: 15000, rejectUnauthorized: false }, (r) => {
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
function apkLinks(b) {
  const out = new Set();
  const re = /https?:\/\/[^"'\s\\<>]{4,160}\.apk[^"'\s\\<>]{0,80}/gi;
  let m;
  while ((m = re.exec(b))) out.add(m[0]);
  return [...out].filter((u) => !/qqdownloader/i.test(u));
}
(async () => {
  const pkg = 'com.tenma.ventures.bjhrhhhxvl';
  const targets = [
    ['小米', 'https://app.mi.com/details?id=' + pkg],
    ['小米-旧', 'http://app.mi.com/details?id=' + pkg],
    ['豌豆荚', 'https://www.wandoujia.com/apps/' + pkg],
    ['应用汇', 'http://www.appchina.com/app/' + pkg],
    ['当乐', 'https://www.d.cn/app/' + pkg + '.html']
  ];
  for (const [name, u] of targets) {
    const r = await get(u, {});
    if (r.err) { console.log(name, '->', r.err); continue; }
    const b = r.body || '';
    const links = apkLinks(b);
    console.log('==', name, 'HTTP', r.code, 'bytes', b.length, 'final', String(r.final).slice(0, 90));
    if (links.length) links.slice(0, 4).forEach((x) => console.log('   APK:', x));
    else {
      const kw = b.match(/(downloadUrl|apkUrl|versionName|"size")[^,}]{0,90}/gi) || [];
      console.log('   字段:', [...new Set(kw)].slice(0, 6).join(' | ').slice(0, 220));
    }
  }
})();
