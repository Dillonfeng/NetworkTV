// live2.wisetv.com.cn 试同样路径；并对比 live-bd
const http = require('http');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const now = Math.floor(Date.now() / 1000);
function get(host, path, headers) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let rq;
    try {
      rq = http.get({ host, path, headers: Object.assign({ 'User-Agent': UA }, headers || {}), timeout: 10000 }, (r) => {
        const chunks = []; r.on('data', (c) => chunks.push(c));
        r.on('end', () => fin({
          code: r.statusCode, server: r.headers.server || '-',
          ct: r.headers['content-type'] || '-',
          body: Buffer.concat(chunks).toString('utf8').replace(/\s+/g, ' ').slice(0, 160)
        }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
const CH = ['TJXW', 'TJWY', 'TJYS', 'TJTY', 'TJKJ', 'TJDS', 'TJSJ'];
(async () => {
  console.log('=== live2.wisetv.com.cn ===');
  for (const c of CH) {
    const r = await get('live2.wisetv.com.cn', '/TJIPTV/' + c + '.m3u8?secret=&timestamp=');
    console.log(('  ' + c).padEnd(9), JSON.stringify(r).slice(0, 230));
  }
  console.log('=== live2 其它路径 ===');
  for (const p of ['/', '/TJIPTV/', '/TJIPTV/TJXW.m3u8', '/TJIPTV/TJXW/index.m3u8', '/TJIPTV/TJXW.m3u8?timestamp=' + now]) {
    const r = await get('live2.wisetv.com.cn', p);
    console.log(('  ' + p).slice(0, 40).padEnd(42), JSON.stringify(r).slice(0, 170));
  }
})();
