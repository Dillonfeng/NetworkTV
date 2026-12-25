// 云图按名查北京各区县台 tvId（get_channel_id_by_name）
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const HOST = 'nowtv-new.xiaoyouzb.net';
function q(name) {
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('fungolive' + t).digest('hex');
  const p = '/channel/get_channel_id_by_name?name=' + encodeURIComponent(name) + '&uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + sign;
  return new Promise((resolve) => {
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    const rq = http.get({ host: HOST, path: p, headers: { 'User-Agent': UA }, timeout: 10000 }, (r) => {
      let d = ''; r.on('data', (c) => d += c);
      r.on('end', () => { let id = null; try { id = JSON.parse(d).data; } catch (e) {} fin(id ? String(id) : null); });
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin('TIMEOUT'); });
    rq.on('error', (e) => fin('ERR' + e.message));
  });
}
(async () => {
  const names = (process.argv[2] || '').split(',').filter(Boolean);
  const out = {};
  for (const n of names) { out[n] = await q(n); console.log((n + '            ').slice(0, 14), out[n]); }
  fs.writeFileSync(path.join(__dirname, '_bj_ids.json'), JSON.stringify(out, null, 1), 'utf8');
})();
