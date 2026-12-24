// 1) 津南域名下枚举其它频道  2) 用津南 Host 打万视达 IP / 反向
const http = require('http');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
function req(opts) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let rq;
    try {
      rq = http.request(Object.assign({ method: 'GET', timeout: 7000 }, opts), (r) => {
        const chunks = []; r.on('data', (c) => { if (chunks.length < 30) chunks.push(c); });
        r.on('end', () => fin({
          code: r.statusCode, ct: (r.headers['content-type'] || '').slice(0, 30),
          head: Buffer.concat(chunks).toString('utf8').replace(/\s+/g, ' ').slice(0, 60)
        }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
    rq.end();
  });
}
(async () => {
  const H = 'play.jinnantv.top';
  console.log('=== A. 津南域名枚举频道 ===');
  for (const s of ['JNTV1', 'JNTV2', 'JNTV3', 'JNTV4', 'TJXW', 'TJWY', 'TJYS', 'TJDS', 'TJTY', 'TJKJ']) {
    for (const p of ['/live/' + s + '.m3u8?ztianjd', '/live/' + s + '/index.m3u8?ztianjd']) {
      const r = await req({ host: H, path: p, headers: { 'User-Agent': UA } });
      if (r.code === 200) console.log('  OK', p, JSON.stringify(r).slice(0, 120));
      else if (p.includes('JNTV1') || p.includes('JNTV3')) console.log('  ', p, r.code || r.err, r.ct || '');
    }
  }
  console.log('=== B. 用津南 Host 请求万视达 IP 的 TJIPTV 路径 ===');
  for (const ip of ['120.233.3.170', '120.233.3.156', '183.232.155.35']) {
    for (const host of [H, 'live2.wisetv.com.cn']) {
      const r = await req({ host: ip, path: '/TJIPTV/TJXW.m3u8?secret=&timestamp=', headers: { 'User-Agent': UA, Host: host } });
      console.log('  ' + ip + ' Host=' + host, JSON.stringify(r).slice(0, 120));
    }
  }
  console.log('=== C. 津南路径套到万视达 IP ===');
  for (const ip of ['120.233.3.170', '183.232.155.35']) {
    const r = await req({ host: ip, path: '/live/JNTV1.m3u8?ztianjd', headers: { 'User-Agent': UA, Host: H } });
    console.log('  ' + ip + ' /live/JNTV1', JSON.stringify(r).slice(0, 120));
  }
})();
