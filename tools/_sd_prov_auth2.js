const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
let COOKIE = '';
function req(opts, body) {
  return new Promise((resolve, reject) => {
    const headers = Object.assign({ 'user-agent': UA, referer: 'https://v.iqilu.com/live/sdtv/', origin: 'https://v.iqilu.com' }, opts.headers || {});
    if (COOKIE) headers.cookie = COOKIE;
    const r = https.request(Object.assign({}, opts, { headers }), (res) => {
      const sc = res.headers['set-cookie'];
      if (sc) COOKIE = sc.map((x) => x.split(';')[0]).join('; ');
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d, h: res.headers }));
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}
function evpKey(pass, salt) {
  let d = Buffer.alloc(0), prev = Buffer.alloc(0);
  while (d.length < 48) { prev = crypto.createHash('md5').update(Buffer.concat([prev, Buffer.from(pass), salt])).digest(); d = Buffer.concat([d, prev]); }
  return { key: d.slice(0, 32), iv: d.slice(32, 48) };
}
function aesEncrypt(text, pass) {
  const salt = crypto.randomBytes(8);
  const { key, iv } = evpKey(pass, salt);
  const c = crypto.createCipheriv('aes-256-cbc', key, iv);
  const enc = Buffer.concat([c.update(Buffer.from(text, 'utf8')), c.final()]);
  return Buffer.concat([Buffer.from('Salted__'), salt, enc]).toString('base64');
}
function aesDecrypt(b64, pass) {
  const buf = Buffer.from(b64, 'base64');
  const { key, iv } = evpKey(pass, buf.slice(8, 16));
  const d = crypto.createDecipheriv('aes-256-cbc', key, iv);
  return Buffer.concat([d.update(buf.slice(16)), d.final()]).toString('utf8');
}
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
(async () => {
  const pg = await req({ host: 'v.iqilu.com', path: '/live/sdtv/', method: 'GET' });
  console.log('page', pg.code, 'cookie=', COOKIE.slice(0, 80));
  const pulse = await req({ host: 'feiying.litenews.cn', path: '/api/v1/auth/pulse', method: 'GET' });
  console.log('pulse', pulse.code, pulse.d.slice(0, 120));
  const key = JSON.parse(pulse.d).data.a, salt = JSON.parse(pulse.d).data.b;
  const cid = '24581';
  const t = Date.now();
  const s = md5(cid + t + salt);
  const body = aesEncrypt(JSON.stringify({ channelMark: cid }), key);
  const r = await req({ host: 'feiying.litenews.cn', path: '/api/v1/auth/exchange?t=' + t + '&s=' + s, method: 'POST', headers: { 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(body) } }, body);
  console.log('exchange', r.code, r.d.slice(0, 200));
  if (r.code === 200) {
    const j = JSON.parse(r.d);
    console.log('inner', aesDecrypt(j.data, key).slice(0, 300));
  }
})();
