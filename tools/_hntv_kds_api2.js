const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
(async () => {
  const ts = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('sha256').update('6ca114a836ac7d73' + ts).digest('hex');
  const d = await new Promise((resolve, reject) => {
    const r = https.get('https://pubmod.hntv.tv/program/getAuth/live/class/program/11/', { headers: { 'User-Agent': UA, sign, timestamp: String(ts) }, timeout: 12000 }, (res) => {
      let b = ''; res.on('data', (c) => b += c); res.on('end', () => resolve(b));
    });
    r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
    r.on('error', reject);
  });
  const list = JSON.parse(d);
  fs.writeFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', JSON.stringify(list, null, 1), 'utf8');
  console.log('频道数', list.length);
  console.log('字段', Object.keys(list[0]).join(','));
  list.forEach((c, i) => console.log(i + '\t' + c.name + '\t' + (c.live ? 'live' : '-') + '\t' + (c.streams || []).join(' | ')));
})();
