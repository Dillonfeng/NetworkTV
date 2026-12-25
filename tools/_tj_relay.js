// 探测 CH 里天津卫视用的两个公开转发源，看能否给出同体系其它频道
const http = require('http');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(host, port, path, timeout) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let rq;
    try {
      rq = http.get({ host, port, path, headers: { 'User-Agent': UA }, timeout: timeout || 6000 }, (r) => {
        const chunks = []; r.on('data', (c) => { if (chunks.length < 200) chunks.push(c); });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '', len: chunks.reduce((a, b) => a + b.length, 0), head: Buffer.concat(chunks).toString('utf8').slice(0, 120).replace(/\s+/g, ' ') }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  console.log('=== A. 110.72.84.44:808 根与列表 ===');
  for (const p of ['/', '/hls/', '/hls/20/index.m3u8', '/list.txt', '/channel.txt']) {
    console.log(('  ' + p).padEnd(22), JSON.stringify(await get('110.72.84.44', 808, p)).slice(0, 170));
  }
  console.log('=== B. 110.72.84.44:808 枚举 hls/1..40 ===');
  const live = [];
  for (let n = 1; n <= 40; n++) {
    const r = await get('110.72.84.44', 808, '/hls/' + n + '/index.m3u8', 4000);
    if (r.code === 200) live.push(n);
  }
  console.log('  可播频道号:', live.join(',') || '无');
  console.log('=== C. 218.13.138.139:59901 天津卫视相邻号 ===');
  for (let n = 130; n <= 145; n++) {
    const id = ('000' + n).slice(-4) + '_1';
    const r = await get('218.13.138.139', 59901, '/tsfile/live/' + id + '.m3u8?key=txiptv&playlive=1&authid=0', 4000);
    if (r.code === 200) console.log('   OK', id, JSON.stringify(r).slice(0, 100));
  }
})();
