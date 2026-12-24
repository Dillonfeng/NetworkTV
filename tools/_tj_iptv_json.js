// 拉津云 IPTV 频道表
const https = require('https');
const http = require('http');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36';
function get(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    rq = lib.get(u, { headers: { 'User-Agent': UA, 'Referer': 'https://www.app2020.tjyun.com/' }, timeout: 20000, rejectUnauthorized: false }, (r) => {
      if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 4) {
        r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
        return get(nx, depth + 1).then(fin);
      }
      let d = ''; r.setEncoding('utf8');
      r.on('data', (c) => { if (d.length < 2000000) d += c; });
      r.on('end', () => fin({ code: r.statusCode, body: d, ct: r.headers['content-type'] || '' }));
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const u = 'https://www.app2020.tjyun.com/jyappv300/public/iptv_today.json';
  const r = await get(u);
  console.log('HTTP', r.code || r.err, 'bytes', (r.body || '').length, r.ct || '');
  if (r.err) return;
  const b = r.body;
  const fs = require('fs');
  const path = require('path');
  fs.writeFileSync(path.join(__dirname, '_tj_iptv.json'), b, 'utf8');
  let j;
  try { j = JSON.parse(b); } catch (e) { console.log('非 JSON，前 400:', b.slice(0, 400)); return; }
  console.log('顶层键:', Object.keys(j).join(','));
  console.log(JSON.stringify(j, null, 1).slice(0, 2600));
})();
