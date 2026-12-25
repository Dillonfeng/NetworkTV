// 天津电视台北方网子站：逐频道页找播放器与流地址（页面为 GBK）
const http = require('http');
const fs = require('fs');
const path = require('path');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const BASE = 'http://tjtv.enorth.com.cn';
const PAGES = [
  ['卫视', '/weishi/index.htm'], ['新闻', '/news/index.shtml'], ['综艺', '/zongyi/index1.htm'],
  ['影视', '/yingshi/index.shtml'], ['都市', '/dspd/index.htm'], ['体育', '/sports/index.htm'],
  ['教育', '/jypd/index.shtml'], ['购物', '/gwpd/index.shtml']
];
function get(p, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let rq;
    try {
      rq = http.get(BASE + p, { headers: { 'User-Agent': UA }, timeout: 12000 }, (r) => {
        if ([301, 302, 307].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume();
          let nx = r.headers.location;
          if (nx.startsWith('http')) return getAbs(nx, depth + 1).then(fin);
          return get(nx, depth + 1).then(fin);
        }
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(chunks) }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
function getAbs(u, depth) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let rq;
    try {
      rq = http.get(u, { headers: { 'User-Agent': UA }, timeout: 12000 }, (r) => {
        const chunks = []; r.on('data', (c) => chunks.push(c));
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(chunks), final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
// GBK 解码（Node 无内置，够用即可：ASCII 保持，中文忽略）
function ascii(s) { return s.toString('latin1'); }
(async () => {
  for (const [name, p] of PAGES) {
    const r = await get(p);
    if (r.err) { console.log(name, 'ERR', r.err); continue; }
    const s = ascii(r.buf);
    console.log('==', name, p, 'HTTP', r.code, 'bytes', r.buf.length);
    const streams = s.match(/https?:\/\/[^"'\s\\<>]{6,150}\.(?:m3u8|flv)[^"'\s\\<>]{0,60}/gi) || [];
    if (streams.length) [...new Set(streams)].slice(0, 4).forEach((x) => console.log('   STREAM:', x));
    const players = s.match(/(?:src|url|file)\s*[:=]\s*["']([^"']{10,180})["']/gi) || [];
    const cand = players.filter((x) => /live|player|tv|stream|m3u8|flv|php/i.test(x));
    if (cand.length) [...new Set(cand)].slice(0, 5).forEach((x) => console.log('   PLAYER:', x.slice(0, 150)));
    const ifr = s.match(/<iframe[^>]+src=["']([^"']+)["']/gi) || [];
    if (ifr.length) [...new Set(ifr)].slice(0, 3).forEach((x) => console.log('   IFRAME:', x.slice(0, 150)));
    const js = (s.match(/<script[^>]+src=["']([^"']+)["']/gi) || []).map((x) => (x.match(/src=["']([^"']+)/) || [])[1]);
    if (js.length) console.log('   JS:', js.slice(0, 4).join(' | '));
    fs.writeFileSync(path.join(__dirname, '_tj_' + name + '.html'), r.buf);
  }
})();
