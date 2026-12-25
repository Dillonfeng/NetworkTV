const https = require('https');
const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
(async () => {
  const ts = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('6ca114a836ac7d73' + ts).digest('hex');
  const url = 'https://pubmod.hntv.tv/program/getAuth/live/class/program/11/';
  const body = await new Promise((resolve, reject) => {
    const r = https.get(url, { headers: { 'User-Agent': UA, sign, timestamp: String(ts), Referer: 'https://static.hntv.tv/' }, timeout: 12000 }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
    r.on('error', reject);
  });
  console.log('HTTP', body.code, 'bytes', body.d.length);
  let j; try { j = JSON.parse(body.d); } catch (e) { console.log(body.d.slice(0, 300)); return; }
  const list = Array.isArray(j) ? j : (j.data || []);
  console.log('频道数', list.length);
  require('fs').writeFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', JSON.stringify(list, null, 1), 'utf8');
  list.forEach((c) => console.log([c.name, c.cid, c.live, (c.video_streams && c.video_streams[0]) || ''].join('\t')));
})();
