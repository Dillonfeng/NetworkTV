// 房山融媒 live_list 接口
const http = require('http');
const https = require('https');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(u) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const lib = u.startsWith('https') ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, 'Referer': 'https://www.funhillrm.cn/' }, timeout: 12000, rejectUnauthorized: false }, (r) => {
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 400000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '', body: d }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const u of ['https://mapinew.funhillrm.cn/api/open/fs/live_list.php', 'http://mapinew.funhillrm.cn/api/open/fs/live_list.php']) {
    const r = await get(u);
    console.log('==', u, '->', r.code || r.err, (r.ct || ''));
    console.log(String(r.body || '').slice(0, 1500));
  }
})();
