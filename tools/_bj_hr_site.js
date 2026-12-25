// 怀柔广电官网：找直播入口与流地址
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function fetch(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 10000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return fetch(nx, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 400000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d, final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const u of ['http://www.huairtv.com/', 'https://www.huairtv.com/']) {
    const r = await fetch(u);
    if (r.err) { console.log(u, 'ERR', r.err); continue; }
    const b = r.body || '';
    console.log(u, 'HTTP', r.code, 'bytes', b.length, 'title', (b.match(/<title>([^<]*)/) || [])[1]);
    fs.writeFileSync(path.join(__dirname, '_bj_hr_home.html'), b, 'utf8');
    const re = /(m3u8|\.flv|pili|直播|live)/gi; let m; const seen = new Set();
    while ((m = re.exec(b))) {
      const s = b.slice(Math.max(0, m.index - 45), m.index + 80).replace(/\s+/g, ' ');
      if (!seen.has(s) && seen.size < 12) { seen.add(s); console.log('  HIT', s); }
    }
    const lre = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]{0,40}?)<\/a>/gi;
    while ((m = lre.exec(b))) {
      const txt = m[2].replace(/<[^>]+>/g, '').trim();
      if (/直播|电视|广播|live/i.test(txt) || /live/i.test(m[1])) console.log('  LINK', txt.slice(0, 18), '->', m[1]);
    }
  }
})();
