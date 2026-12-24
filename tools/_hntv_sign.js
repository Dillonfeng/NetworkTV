const https = require('https');
const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const N = '6ca114a836ac7d73';
function call(sign, ts, hv) {
  return new Promise((resolve) => {
    const r = https.get('https://pubmod.hntv.tv/program/getAuth/live/class/program/11/', { headers: { 'User-Agent': UA, sign, timestamp: String(ts), Referer: 'https://static.hntv.tv/kds/' }, timeout: 10000 }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d, hv }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0, d: 'timeout' }); });
    r.on('error', (e) => resolve({ code: -1, d: e.code }));
  });
}
(async () => {
  for (const unit of ['s', 'ms']) {
    const ts = unit === 's' ? Math.floor(Date.now() / 1000) : Date.now();
    const cands = [
      ['md5(n+t)', crypto.createHash('md5').update(N + ts).digest('hex')],
      ['md5(t+n)', crypto.createHash('md5').update(ts + N).digest('hex')],
      ['MD5upper', crypto.createHash('md5').update(N + ts).digest('hex').toUpperCase()],
      ['sha1', crypto.createHash('sha1').update(N + ts).digest('hex')],
      ['sha256', crypto.createHash('sha256').update(N + ts).digest('hex')],
    ];
    for (const [name, sign] of cands) {
      const r = await call(sign, ts, unit + ':' + name);
      const head = r.d.slice(0, 120);
      console.log(unit, name, '=>', r.code, /签名/.test(head) ? 'sign fail' : head);
      if (!/签名/.test(head) && r.code === 200) return;
    }
  }
})();
