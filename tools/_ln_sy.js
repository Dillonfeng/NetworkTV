// 沈阳新闻 b7/lnsytv 源：带 Referer + 变体名，走完整跳转链
const http = require('http'), https = require('https'), crypto = require('crypto');
const SALT = 'ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu';
function one(u, to, headers) {
  return new Promise(res => {
    let done = false; const fin = o => { if (!done) { done = true; res(o) } };
    let r;
    try {
      r = (u.startsWith('https') ? https : http).get(u, { headers: Object.assign({ 'User-Agent': 'Mozilla/5.0' }, headers || {}), timeout: to || 10000, rejectUnauthorized: false }, x => {
        const ch = []; x.on('data', c => { if (ch.length < 60) ch.push(c) }); x.on('end', () => fin({ code: x.statusCode, body: Buffer.concat(ch), text: Buffer.concat(ch).toString('utf8'), loc: x.headers.location }));
      });
    } catch (e) { return fin({ code: 0, err: e.message }) }
    r.on('timeout', () => { try { r.destroy() } catch (e) {}; fin({ code: 0, err: 'timeout' }) });
    r.on('error', e => fin({ code: 0, err: e.message }));
  });
}
(async () => {
  const cfg = JSON.parse((await one('http://tvnow-pic.xiaoyouzb.net/00000091host/1.json')).body.toString());
  const H = String(cfg.host).replace(/^https?:\/+/, '').replace(/^\/+/, '');
  const live1 = H + '/' + cfg.key1 + cfg.num1;
  const cases = [
    ['lnsytv', 'lnsyxw', { 'Referer': 'https://sjvue.yunshengjing.com/' }],
    ['lnsytv', 'lnsyxw', {}],
    ['lnsytv1', 'lnsyxw', { 'Referer': 'https://sjvue.yunshengjing.com/' }],
    ['lnsytv1', 'lnsyxw1', {}],
    ['lnsytv2', 'lnsyxw2', {}]
  ];
  for (const [f, id, hdr] of cases) {
    const t = Math.floor(Date.now() / 1000);
    const sign = crypto.createHash('md5').update(id + cfg.app + SALT + cfg.version + cfg.mac + t + cfg.ev).digest('hex');
    const u = 'http://' + live1 + '/' + f + '.m3u8?id=' + id + '&app=' + cfg.app + '&version=' + cfg.version + '&mac=' + cfg.mac + '&nwtime=' + t + '&sign=' + sign + '&ev=' + cfg.ev;
    let r = await one(u, 10000, hdr);
    console.log((f + '/' + id + (hdr.Referer ? ' +Ref' : '')).padEnd(26), r.code || r.err, (r.text || '').replace(/\s+/g, ' ').slice(0, 80));
    // 跟随一次
    if (r.code >= 300 && r.code < 400 && r.loc) {
      const r2 = await one(r.loc.startsWith('http') ? r.loc : new URL(r.loc, u).href, 10000, hdr);
      console.log('    → ', r2.code || r2.err, (r2.text || '').replace(/\s+/g, ' ').slice(0, 90));
    }
  }
})();
