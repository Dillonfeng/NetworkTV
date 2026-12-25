const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36';
const ts = Math.floor(Date.now() / 1000);
const sign = crypto.createHash('sha256').update('6ca114a836ac7d73' + ts).digest('hex');
function get(path) {
  return new Promise((resolve) => {
    https.get('https://pubmod.hntv.tv' + path, { headers: { 'user-agent': UA, sign, timestamp: String(ts), referer: 'https://static.hntv.tv/kds/' }, timeout: 9000 }, (r) => {
      let d = ''; r.on('data', (c) => d += c); r.on('end', () => resolve(d));
    }).on('error', () => resolve(''));
  });
}
(async () => {
  for (const cls of [6, 18, 7, 8, 9, 10]) {
    const d = await get('/program/getAuth/live/class/program/' + cls + '/');
    let a = null; try { a = JSON.parse(d); } catch (e) {}
    console.log('== class ' + cls, Array.isArray(a) ? a.length : 'notarray');
    if (Array.isArray(a)) {
      a.slice(0, 10).forEach((x) => console.log('  ', x.cid, x.name, '|', (x.video_streams || [])[0] || (x.streams || [])[0] || '-'));
      fs.writeFileSync('E:/Home PC/NetworkTV/tools/_hntv_class' + cls + '.json', JSON.stringify(a, null, 1), 'utf8');
    }
  }
})();
