// 用 mntv AppKey/AppSecret 试算 wisetv 的 secret，判断 403 是签名还是地域
const http = require('http');
const crypto = require('crypto');
const HOST = 'live-bd.wisetv.com.cn';
const KEY = '7bec4d174989cbd2bc3c0f06a184393a1bb83a93aada20d4750c7e79f5a92bde';
const SEC = '31259b4218bbd083a56ef5c5527b102b';
const PATH = '/TJIPTV/TJXW.m3u8';
const UA = 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36';
function md5(s) { return crypto.createHash('md5').update(s).digest('hex'); }
function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function get(path) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let rq;
    try {
      rq = http.get({ host: HOST, path, headers: { 'User-Agent': UA }, timeout: 8000 }, (r) => {
        const chunks = []; r.on('data', (c) => { if (chunks.length < 50) chunks.push(c); });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '' }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const ts = Math.floor(Date.now() / 1000);
  const cands = {
    'md5(key+ts+sec)': md5(KEY + ts + SEC),
    'md5(ts+key+sec)': md5(ts + KEY + SEC),
    'md5(key+sec+ts)': md5(KEY + SEC + ts),
    'md5(sec+key+ts)': md5(SEC + KEY + ts),
    'md5(path+ts+sec)': md5(PATH + ts + SEC),
    'md5(ts+sec)': md5(ts + SEC),
    'md5(path+sec+ts)': md5(PATH + SEC + ts),
    'sha256(key+ts+sec)': sha256(KEY + ts + SEC),
    'sec原文': SEC,
    'key原文': KEY,
    'md5(sec)': md5(SEC)
  };
  for (const [name, val] of Object.entries(cands)) {
    const p = PATH + '?secret=' + encodeURIComponent(val) + '&timestamp=' + ts;
    const r = await get(p);
    console.log((name + '                    ').slice(0, 22), JSON.stringify(r));
    if (r.code === 200) { console.log('  *** 命中:', p); }
  }
})();
