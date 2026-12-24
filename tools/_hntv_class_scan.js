const https = require('https');
const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36';
const ts = Math.floor(Date.now() / 1000);
const sign = crypto.createHash('sha256').update('6ca114a836ac7d73' + ts).digest('hex');
function req(path) {
  return new Promise((resolve) => {
    const r = https.get('https://pubmod.hntv.tv' + path, { headers: { 'user-agent': UA, sign, timestamp: String(ts), referer: 'https://static.hntv.tv/kds/' }, timeout: 8000 }, (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0, d: '' }); });
    r.on('error', (e) => resolve({ code: -1, d: e.code }));
  });
}
(async () => {
  const out = [];
  for (let cls = 1; cls <= 40; cls++) {
    const p = '/program/getAuth/live/class/program/' + cls + '/';
    const r = await req(p);
    let arr = null;
    try { arr = JSON.parse(r.d); } catch (e) {}
    if (Array.isArray(arr) && arr.length) {
      out.push([cls, arr.length, arr.slice(0, 6).map((x) => x.name).join('/')]);
      console.log('class ' + cls + ' -> ' + arr.length + ' 个: ' + arr.slice(0, 8).map((x) => x.name).join(' / '));
    } else {
      console.log('class ' + cls + ' -> ' + r.code + ' ' + String(r.d).slice(0, 40));
    }
  }
  console.log('有数据的 class 数', out.length);
})();
