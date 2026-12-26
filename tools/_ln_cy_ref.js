// 朝阳台 403：Referer / UA 变体
const https = require('https'), http = require('http');
const U = 'https://play.cytv01.cygbdst.com/live/cyxwtv.m3u8';
function get(u, headers) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let rq;
    try {
      rq = https.get(u, { headers, timeout: 10000, rejectUnauthorized: false }, r => {
        let d = ''; r.on('data', c => { if (d.length < 1500) d += c });
        r.on('end', () => fin({ code: r.statusCode, body: d }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const variants = [
    ['无Referer', { 'User-Agent': 'Mozilla/5.0' }],
    ['官网Referer', { 'User-Agent': 'Mozilla/5.0', 'Referer': 'http://www.cygbdst.com/' }],
    ['同源Referer', { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://play.cytv01.cygbdst.com/' }],
    ['移动UA', { 'User-Agent': 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Mobile Safari/537.36' }],
    ['空UA', {}],
    ['播放器UA', { 'User-Agent': 'Lavf/58.76.100' }]
  ];
  for (const [n, h] of variants) {
    const r = await get(U, h);
    console.log((n + '            ').slice(0, 14), r.code || r.err, (r.body || '').replace(/\s+/g, ' ').slice(0, 90));
  }
})();
