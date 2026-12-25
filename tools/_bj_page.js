// 抓指定站点，输出含 m3u8/flv/直播/live 的片段与相关链接
const http = require('http');
const https = require('https');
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
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 12000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 4) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return fetch(nx, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 800000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d, final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const u = process.argv[2];
  const r = await fetch(u);
  if (r.err) return console.log('ERR', r.err);
  const b = r.body;
  console.log('HTTP', r.code, 'bytes', b.length, 'final', r.final, 'title', (b.match(/<title>([^<]*)/) || [])[1]);
  const re = /(m3u8|\.flv|live[^"'<> ]{0,40})/gi; let m; const seen = new Set();
  while ((m = re.exec(b))) { const s = b.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, ' '); if (!seen.has(s) && seen.size < 12) { seen.add(s); console.log('  HIT', s); } }
  const lre = /<a[^>]+href=["']([^"']+)["'][^>]*>([^<]{0,24})</gi; const lk = [];
  while ((m = lre.exec(b)) && lk.length < 400) { if (/直播|电视|融媒|视频|live/i.test(m[2]) || /live|zb|tv/i.test(m[1])) lk.push(m[2].trim() + ' -> ' + m[1]); }
  console.log('links', lk.slice(0, 20).join('\n      '));
})();
