// 枚举 srs.beijihainews.com.cn 上的辽宁各台
const http = require('http'), https = require('https');
const UA = 'Mozilla/5.0';
function get(u) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let rq;
    try {
      rq = https.get(u, { headers: { 'User-Agent': UA }, timeout: 8000, rejectUnauthorized: false }, r => {
        let d = ''; r.on('data', c => { if (d.length < 3000) d += c });
        r.on('end', () => fin({ code: r.statusCode, body: d }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
const CITY = ['jinzhou', 'shenyang', 'dalian', 'anshan', 'fushun', 'benxi', 'dandong', 'yingkou', 'fuxin', 'liaoyang', 'panjin', 'tieling', 'chaoyang', 'huludao', 'liaoning', 'ln'];
(async () => {
  const ok = [];
  for (const c of CITY) {
    const found = [];
    for (let n = 1; n <= 6; n++) {
      const u = 'https://srs.beijihainews.com.cn/video/' + c + n + '/index.m3u8';
      const r = await get(u);
      if (r.code === 200 && /^#EXTM3U/.test(r.body.trim())) {
        // 取最新分片名看日期
        const ts = (r.body.match(/\/(\d{8})\//) || [])[1] || '';
        found.push(c + n + '(' + ts + ')');
        ok.push({ ch: c + n, url: u, date: ts });
      }
    }
    if (found.length) console.log('  ' + c + ': ' + found.join(' '));
  }
  console.log('\n可播候选', ok.length);
  require('fs').writeFileSync(__dirname + '/_ln_srs.json', JSON.stringify(ok, null, 1));
})();
