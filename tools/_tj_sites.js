// 批量抓天津区站，找直播流与入口
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const SITES = [
  ['河西', 'hexitv.com'], ['滨海', 'binhaitv.cn'], ['北辰', 'beichentv.com'], ['蓟州', 'jizhoutv.com']
];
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
        const chunks = []; r.on('data', (c) => { if (chunks.length < 400) chunks.push(c); });
        r.on('end', () => fin({ code: r.statusCode, final: u, buf: Buffer.concat(chunks) }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const [cn, host] of SITES) {
    let r = await fetch('http://' + host + '/');
    if (r.err) { console.log(cn, host, 'ERR', r.err); continue; }
    let b = r.buf.toString('utf8');
    // 乱码则尝试 GBK（PowerShell 不便，简单判断：中文少就算乱码，改用 latin1 提 URL）
    console.log('=====', cn, host, 'HTTP', r.code, 'bytes', r.buf.length, 'final', r.final);
    const streams = b.match(/https?:\/\/[^"'\s\\<>]{6,160}\.(?:m3u8|flv)[^"'\s\\<>]{0,60}/gi) || [];
    if (streams.length) [...new Set(streams)].slice(0, 5).forEach((x) => console.log('  STREAM:', x));
    const lre = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]{0,40}?)<\/a>/gi;
    let m; const links = [];
    while ((m = lre.exec(b))) {
      const txt = m[2].replace(/<[^>]+>/g, '').trim();
      if (/直播|电视|视频|live|点播/i.test(txt) || /live|tv|zhibo|video/i.test(m[1])) {
        if (links.length < 8) links.push(txt.slice(0, 16) + ' -> ' + m[1]);
      }
    }
    if (links.length) links.forEach((x) => console.log('  LINK:', x));
    const api = b.match(/https?:\/\/[^"'\s\\<>]{4,80}(?:api|live|video|json)[^"'\s\\<>]{0,60}/gi) || [];
    if (api.length) [...new Set(api)].slice(0, 4).forEach((x) => console.log('  API:', x));
    fs.writeFileSync(path.join(__dirname, '_tj_site_' + host.replace(/\W/g, '_') + '.html'), r.buf);
  }
})();
