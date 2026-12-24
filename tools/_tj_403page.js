// 看 live2 / live-bd 403 页面的完整文案
const http = require('http');
const https = require('https');
const UA = 'Mozilla/5.0 (Linux; Android 12; Pixel 5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
function get(host, path, proto) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const lib = proto === 'https' ? https : http;
    let rq;
    try {
      rq = lib.get({ host, path, headers: { 'User-Agent': UA }, timeout: 12000, rejectUnauthorized: false }, (r) => {
        const chunks = []; r.on('data', (c) => chunks.push(c));
        r.on('end', () => fin({ code: r.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const [host, proto] of [['live2.wisetv.com.cn', 'http'], ['live-bd.wisetv.com.cn', 'http']]) {
    const r = await get(host, '/TJIPTV/TJXW.m3u8?secret=&timestamp=', proto);
    console.log('=====', host, proto, r.code || r.err, '=====');
    let b = r.body || '';
    // 去标签，只留文字
    b = b.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    console.log(b.slice(0, 500));
  }
})();
