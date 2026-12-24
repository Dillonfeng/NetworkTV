// 顺义：找 24h 直播入口 + 看 playerJson 结构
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
  // 1) 首页找直播入口
  const home = await get('https://www.bjsytv.cn/');
  const b = home.body || '';
  console.log('首页 HTTP', home.code || home.err, 'bytes', b.length);
  fs.writeFileSync(path.join(__dirname, '_bj_sy_home.html'), b, 'utf8');
  const lre = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]{0,60}?)<\/a>/gi;
  let m;
  while ((m = lre.exec(b))) {
    const href = m[1], txt = m[2].replace(/<[^>]+>/g, '').trim();
    if (/直播|电视|广播|live/i.test(txt) || /live/i.test(href)) console.log('LINK', txt.slice(0, 20), '->', href);
  }
  // 页面内直播关键词
  const kre = /(直播|live|playerJson\/live)/gi;
  const seen = new Set();
  while ((m = kre.exec(b))) {
    const s = b.slice(Math.max(0, m.index - 50), m.index + 90).replace(/\s+/g, ' ');
    if (!seen.has(s) && seen.size < 10) { seen.add(s); console.log('HIT', s); }
  }
  // 2) playerJson newvod 结构参考
  const pj = await get('https://media.sydst.chinamcloud.com/sydst/media/playerJson/newvod/9cbb39a8bf30479fa6721410d9e6ad57.js', 'https://www.bjsytv.cn/station.index.phtml?id=9502&type=live');
  console.log('playerJson newvod ->', pj.code || pj.err, String(pj.body || '').slice(0, 600));
})();
