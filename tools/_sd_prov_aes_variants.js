const https = require('https');
const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36';
let COOKIE = '';
function req(opts, body) {
  return new Promise((resolve, reject) => {
    const headers = Object.assign({ 'user-agent': UA, referer: 'https://v.iqilu.com/live/sdtv/', origin: 'https://v.iqilu.com' }, opts.headers || {});
    if (COOKIE) headers.cookie = COOKIE;
    const r = https.request(Object.assign({}, opts, { headers }), (res) => {
      const sc = res.headers['set-cookie'];
      if (sc) COOKIE = sc.map((x) => x.split(';')[0]).join('; ');
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
function enc(text, key, mode, ivMode) {
  const k = Buffer.from(key, 'utf8');
  const iv = ivMode === 'key' ? k : Buffer.alloc(16, 0);
  if (mode === 'ecb') {
    const c = crypto.createCipheriv('aes-128-ecb', k, null);
    return Buffer.concat([c.update(text, 'utf8'), c.final()]).toString('base64');
  }
  const c = crypto.createCipheriv('aes-128-cbc', k, iv);
  return Buffer.concat([c.update(text, 'utf8'), c.final()]).toString('base64');
}
const plain = JSON.stringify({ channelMark: '24581' });
(async () => {
  await req({ host: 'v.iqilu.com', path: '/live/sdtv/', method: 'GET' });
  const pulse = JSON.parse((await req({ host: 'feiying.litenews.cn', path: '/api/v1/auth/pulse', method: 'GET' })).d);
  const key = pulse.data.a, salt = pulse.data.b;
  const variants = [
    ['ecb', 'ecb', ''],
    ['cbc-ivkey', 'cbc', 'key'],
    ['cbc-ivzero', 'cbc', 'zero'],
  ];
  for (const [name, mode, ivMode] of variants) {
    const t = Date.now();
    const s = md5('24581' + t + salt);
    const body = enc(plain, key, mode, ivMode);
    const r = await req({ host: 'feiying.litenews.cn', path: '/api/v1/auth/exchange?t=' + t + '&s=' + s, method: 'POST', headers: { 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(body) } }, body);
    console.log(name, r.code, r.d.slice(0, 160));
  }
})();
