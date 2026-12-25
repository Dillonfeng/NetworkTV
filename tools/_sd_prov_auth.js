const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function req(opts, body) {
  return new Promise((resolve, reject) => {
    const r = https.request(Object.assign({ headers: Object.assign({ 'user-agent': UA }, opts.headers || {}) }, opts), (res) => {
      let d = ''; res.on('data', (c) => d += c); res.on('end', () => resolve({ code: res.statusCode, d }));
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}
// CryptoJS 兼容：AES 口令模式（OpenSSL 格式，EVP_BytesToKey MD5 1轮，AES-256-CBC）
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
  const salt = buf.slice(8, 16);
  const { key, iv } = evpKey(pass, salt);
  const d = crypto.createDecipheriv('aes-256-cbc', key, iv);
  return Buffer.concat([d.update(buf.slice(16)), d.final()]).toString('utf8');
}
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

(async () => {
  const pulse = JSON.parse((await req({ host: 'feiying.litenews.cn', path: '/api/v1/auth/pulse', method: 'GET' })).d);
  const key = pulse.data.a, salt = pulse.data.b;
  console.log('pulse', key, salt);

  const pages = [['山东卫视','sdtv'],['齐鲁频道','qlpd'],['新闻频道','ggpd'],['体育休闲','typd'],['生活频道','shpd'],['综艺频道','zypd'],['农科频道','nkpd'],['文旅频道','yspd'],['少儿频道','sepd'],['国际频道','gjpd'],['居家购物','gwpd']];
  const out = {};
  for (const [name, slug] of pages) {
    const html = (await req({ host: 'v.iqilu.com', path: '/live/' + slug + '/', method: 'GET' })).d;
    const m = /_pdCid\s*=\s*"(\d+)"/.exec(html);
    if (!m) { console.log(name, 'no cid'); continue; }
    const cid = m[1];
    const t = Date.now();
    const s = md5(cid + t + salt);
    const body = aesEncrypt(JSON.stringify({ channelMark: cid }), key);
    const r = await req({ host: 'feiying.litenews.cn', path: '/api/v1/auth/exchange?t=' + t + '&s=' + s, method: 'POST', headers: { 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(body) } }, body);
    let url = null, code = null;
    try {
      const j = JSON.parse(r.d);
      code = j.code;
      const inner = JSON.parse(aesDecrypt(j.data, key));
      url = inner.data && inner.data.url;
    } catch (e) { console.log(name, 'parse fail', r.code, r.d.slice(0, 120), e.message); continue; }
    console.log((url ? 'OK' : 'FAIL'), name, 'cid=' + cid, 'code=' + code, url || '');
    if (url) out[name] = url;
  }
  fs.writeFileSync('E:/Home PC/NetworkTV/tools/_sd_prov.json', JSON.stringify(out, null, 1), 'utf8');
})();
