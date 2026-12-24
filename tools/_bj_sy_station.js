// 顺义电视台 24h 直播页
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(u, ref) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const lib = u.startsWith('https') ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, Referer: ref || 'https://www.bjsytv.cn/' }, timeout: 12000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 307].includes(r.statusCode) && r.headers.location) { r.resume(); return fin({ code: r.statusCode, loc: r.headers.location }); }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 600000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const r = await get('https://www.bjsytv.cn/station/index');
  const b = r.body || '';
  console.log('HTTP', r.code || r.err, 'bytes', b.length, 'title', (b.match(/<title>([^<]*)/) || [])[1]);
  fs.writeFileSync(path.join(__dirname, '_bj_sy_station.html'), b, 'utf8');
  const re = /(m3u8|\.flv|auth_key|livepgc|playerJson|createPlayer|video:\/\/|live:\/\/|iframe[^>]{0,140})/gi;
  let m; const seen = new Set();
  while ((m = re.exec(b))) {
    const s = b.slice(Math.max(0, m.index - 70), m.index + 160).replace(/\s+/g, ' ');
    if (!seen.has(s) && seen.size < 16) { seen.add(s); console.log('HIT', s); }
  }
  const js = (b.match(/<script[^>]+src=["']([^"']+)/gi) || []).map((x) => (x.match(/src=["']([^"']+)/) || [])[1]);
  console.log('JS:', js.join(' | '));
})();
