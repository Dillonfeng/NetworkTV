const https = require('https');
const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function call(headers) {
  return new Promise((resolve) => {
    const r = https.get('https://pubmod.hntv.tv/program/getAuth/live/class/program/11/', { headers: Object.assign({ 'User-Agent': UA }, headers), timeout: 10000 }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0, d: 'timeout' }); });
    r.on('error', (e) => resolve({ code: -1, d: e.code }));
  });
}
(async () => {
  const ts = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('6ca114a836ac7d73' + ts).digest('hex');
  const variants = [
    { sign, timestamp: String(ts) },
    { sign, timestamp: String(ts), Origin: 'https://static.hntv.tv', Referer: 'https://static.hntv.tv/kds/' },
    { sign, timestamp: String(ts), 'x-requested-with': 'XMLHttpRequest', Referer: 'https://www.hntv.tv/kds/index' },
  ];
  for (const h of variants) {
    const r = await call(h);
    console.log('---', JSON.stringify(h).slice(0, 80), '=>', r.code, r.d.slice(0, 200));
  }
})();
