// 诊断：辽宁全 404 是方法错还是源没了
// 1) 打印辽宁台原始源与构造后的 KDS 地址  2) 用一个已知在播的台做同族对照
const http = require('http'), https = require('https'), crypto = require('crypto');
const UA = 'Mozilla/5.0';
const SALT = 'ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu';
function one(u, to) {
  return new Promise(res => {
    let done = false; const fin = o => { if (!done) { done = true; res(o) } };
    let r;
    try { r = (u.startsWith('https') ? https : http).get(u, { headers: { 'User-Agent': UA }, timeout: to || 12000, rejectUnauthorized: false }, x => {
      const ch = []; x.on('data', c => ch.push(c)); x.on('end', () => fin({ code: x.statusCode, body: Buffer.concat(ch), loc: x.headers.location }));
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
  const b7 = forceH === 2 ? h2 : h1;
  let lurl = origin.replace('&pwd=jsdecode', '');
  const id = origin.indexOf('&id=') !== -1 ? origin.substring(origin.indexOf('&id=') + 4).split('&')[0] : origin.substring(origin.indexOf('?id=') + 4).split('&')[0];
  for (const p of [['v.91kds.com/b7', b7], ['v.91kds.com/c7', h2], ['v.91kds.cn/b7', b7], ['v.91kds.cn/c7', h2], ['v.91kds.cn/live1', h1], ['v.91kds.cn/live2', h2], ['utuxx.91kds.cn/live1', h1], ['utuxx.91kds.cn/live2', h2]]) { lurl = lurl.split(p[0]).join(p[1]) }
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update(id + cfg.app + SALT + cfg.version + cfg.mac + t + cfg.ev).digest('hex');
  return { url: lurl + '&app=' + cfg.app + '&version=' + cfg.version + '&mac=' + cfg.mac + '&nwtime=' + t + '&sign=' + sign + '&ev=' + cfg.ev, id };
}
(async () => {
  const cfg = JSON.parse((await one('http://tvnow-pic.xiaoyouzb.net/00000091host/1.json')).body.toString());
  console.log('CFG host=' + cfg.host + ' key1=' + cfg.key1 + cfg.num1 + ' key2=' + cfg.key2 + cfg.num2 + ' app=' + cfg.app + ' ver=' + cfg.version);
  for (const [name, id] of [['辽宁经济', '110182'], ['辽宁都市', '111183'], ['锦州新闻综合', '189131']]) {
    const r = await one('http://nowtv-new.xiaoyouzb.cn/channel/get_channel_source?tvId=' + id + '&' + qs());
    const o = JSON.parse(ytDec(JSON.parse(r.body.toString()).data));
    const ls = (o.sourceLabels || []).map(x => x.source).filter(Boolean);
    console.log('\n== ' + name + ' (' + id + ') 源数 ' + ls.length);
    for (const s of ls) {
      console.log('  原始:', s.slice(0, 150));
      if (/91kds/.test(s)) {
        for (const h of [1, 2]) {
          const b = kdsBuild(cfg, s, h);
          const rr = await one(b.url);
          console.log('   h' + h + ' id=' + b.id + ' ->', rr.code, (rr.body || '').toString('utf8').replace(/\s+/g, ' ').slice(0, 90));
          console.log('      URL:', b.url.slice(0, 160));
        }
      }
    }
  }
})();
