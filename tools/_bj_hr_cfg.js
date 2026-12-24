// 怀柔广电网 SPA：抓配置 JS 找 API 端点
const http = require('http');
const fs = require('fs');
const path = require('path');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
function get(p) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const rq = http.get({ host: 'www.huairtv.com', path: p, headers: { 'User-Agent': UA }, timeout: 12000 }, (r) => {
      let d = ''; r.setEncoding('utf8'); r.on('data', (c) => { if (d.length < 1500000) d += c; });
      r.on('end', () => fin({ code: r.statusCode, body: d }));
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const p of ['/IndependentlyDeploy.js?t=1712460101492', '/datahub/website_data/websiteJsonKeyList.js?t=1712460101492']) {
    const r = await get(p);
    console.log('==', p, '->', r.code || r.err, 'bytes', (r.body || '').length);
    const b = r.body || '';
    fs.writeFileSync(path.join(__dirname, '_bj_hr_' + p.split('/').pop().split('?')[0]), b, 'utf8');
    console.log(b.slice(0, 1200));
  }
})();
