// 跟完整跳转链 + 同族对照（河南已知可播台）
const http = require('http'), https = require('https'), crypto = require('crypto');
const UA = 'Mozilla/5.0';
const SALT = 'ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu';
function one(u, to) {
  return new Promise(res => {
    let done = false; const fin = o => { if (!done) { done = true; res(o) } };
    let r;
    try { r = (u.startsWith('https') ? https : http).get(u, { headers: { 'User-Agent': UA }, timeout: to || 12000, rejectUnauthorized: false }, x => {
      const ch = []; x.on('data', c => { if (ch.length < 60) ch.push(c) }); x.on('end', () => fin({ code: x.statusCode, body: Buffer.concat(ch), loc: x.headers.location, hd: x.headers }));
    }); } catch (e) { return fin({ code: 0, err: e.message }) }
    r.on('timeout', () => { try { r.destroy() } catch (e) {}; fin({ code: 0, err: 'timeout' }) });
    r.on('error', e => fin({ code: 0, err: e.message }));
  });
}
function qs() { const t = Math.floor(Date.now() / 1000); return 'uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + crypto.createHash('md5').update('fungolive' + t).digest('hex') }
function ytDec(d) { d = d.slice(2); d = d.slice(0, 20) + d.slice(21); return Buffer.from(d, 'base64').toString('utf8') }
function kdsBuild(cfg, origin, forceH) {
  const at = origin.indexOf('@@'); if (at >= 0) origin = origin.slice(0, at);
  const H = String(cfg.host || '').replace(/^https?:\/+/, '').replace(/^\/+/, '');
  const h1 = H + '/' + cfg.key1 + cfg.num1, h2 = H + '/' + cfg.key2 + cfg.num2;
  let lurl = origin.replace('&pwd=jsdecode', '');
  const id = origin.indexOf('&id=') !== -1 ? origin.substring(origin.indexOf('&id=') + 4).split('&')[0] : origin.substring(origin.indexOf('?id=') + 4).split('&')[0];
  for (const p of [['v.91kds.com/b7', h1], ['v.91kds.com/c7', h2], ['v.91kds.cn/b7', h1], ['v.91kds.cn/c7', h2]]) { lurl = lurl.split(p[0]).join(p[1]) }
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update(id + cfg.app + SALT + cfg.version + cfg.mac + t + cfg.ev).digest('hex');
  return lurl + '&app=' + cfg.app + '&version=' + cfg.version + '&mac=' + cfg.mac + '&nwtime=' + t + '&sign=' + sign + '&ev=' + cfg.ev;
}
async function chain(label, start) {
  console.log('\n=== ' + label + ' ===');
  let cur = start;
  for (let i = 0; i < 5; i++) {
    const r = await one(cur);
    const body = (r.body || '').toString('utf8').replace(/\s+/g, ' ').slice(0, 110);
    console.log(' [' + i + '] ' + r.code + ' ' + cur.slice(0, 105));
    if (r.loc) console.log('      → ' + r.loc.slice(0, 130));
    if (body) console.log('      body: ' + body);
    if (r.code >= 300 && r.code < 400 && r.loc) { cur = r.loc.startsWith('http') ? r.loc : new URL(r.loc, cur).href; continue }
    break;
  }
}
(async () => {
  const cfg = JSON.parse((await one('http://tvnow-pic.xiaoyouzb.net/00000091host/1.json')).body.toString());
  // 辽宁
  for (const [n, id] of [['辽宁经济', '110182'], ['锦州新闻综合', '189131']]) {
    const r = await one('http://nowtv-new.xiaoyouzb.cn/channel/get_channel_source?tvId=' + id + '&' + qs());
    const o = JSON.parse(ytDec(JSON.parse(r.body.toString()).data));
    const s = (o.sourceLabels || [])[0].source;
    await chain('辽宁·' + n, kdsBuild(cfg, s, 2));
  }
  // 同族对照：河南（此前验证可播的 hatv 家族）
  for (const [n, id] of [['河南都市', '110135'], ['河南新闻', '110130']]) {
    try {
      const r = await one('http://nowtv-new.xiaoyouzb.cn/channel/get_channel_source?tvId=' + id + '&' + qs());
      const o = JSON.parse(ytDec(JSON.parse(r.body.toString()).data));
      const ls = (o.sourceLabels || []).map(x => x.source).filter(Boolean);
      if (!ls.length) { console.log('\n对照 ' + n + ' 无源'); continue }
      await chain('对照·' + n, kdsBuild(cfg, ls[0], 1));
    } catch (e) { console.log('对照异常', e.message) }
  }
})();
