// 从公开 IPTV 源表里找所有天津台，逐个实测
const https = require('https');
const http = require('http');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
function get(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 25000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 307].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return get(nx, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 3000000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const lists = [
    ['iptv-org/cn', 'https://iptv-org.github.io/iptv/countries/cn.m3u'],
    ['北京IPTV联通', 'https://m3u.ibert.me/list/q_bj_iptv_unicom.m3u'],
    ['北京IPTV移动', 'https://m3u.ibert.me/list/q_bj_iptv_mobile.m3u']
  ];
  const found = [];
  for (const [name, u] of lists) {
    const r = await get(u);
    if (r.err) { console.log(name, 'ERR', r.err); continue; }
    const b = r.body || '';
    const lines = b.split(/\r?\n/);
    let cur = null;
    for (const l of lines) {
      const t = l.trim();
      if (t.startsWith('#EXTINF')) {
        cur = { name, title: (t.match(/,(.*)$/) || [])[1] || '' };
      } else if (t && !t.startsWith('#') && cur) {
        if (/天津|TJ|Jinjin|Tianjin/i.test(cur.title) || /tianjin|tjjh|tjxw/i.test(t)) {
          found.push({ list: name, title: cur.title, url: t });
        }
        cur = null;
      }
    }
    console.log(name, 'HTTP', r.code, 'bytes', b.length, '天津命中', found.filter((x) => x.list === name).length);
  }
  console.log('=== 天津台候选(' + found.length + ') ===');
  found.forEach((f) => console.log(' [' + f.list + ']', f.title, '->', f.url.slice(0, 120)));
})();
