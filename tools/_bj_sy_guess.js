// 顺义：playerJson/live 猜测 + 页面直播 tab 结构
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
  // 1) 已保存页面里的「直播」上下文
  const b = fs.readFileSync(path.join(__dirname, '_bj_sy_station.html'), 'utf8');
  const kre = /直播/g; let m;
  while ((m = kre.exec(b))) console.log('CTX', b.slice(Math.max(0, m.index - 90), m.index + 70).replace(/\s+/g, ' '));
  // 2) 用 PGC 房间 hash 猜 playerJson/live
  const ROOM = 'f37b95ea2af059da38e70df4f20bd1d6';
  for (const kind of ['live', 'newlive', 'tv']) {
    const u = 'https://media.sydst.chinamcloud.com/sydst/media/playerJson/' + kind + '/' + ROOM + '.js';
    const r = await get(u);
    console.log('==', kind, '->', r.code || r.err, 'bytes', (r.body || '').length, String(r.body || '').slice(0, 160));
  }
  // 3) 旧签名点播 vod 的同 id 试探
  const v = await get('https://media.sydst.chinamcloud.com/sydst/media/playerJson/vod/' + ROOM + '.js');
  console.log('== vod ->', v.code || v.err, 'bytes', (v.body || '').length, String(v.body || '').slice(0, 120));
})();
