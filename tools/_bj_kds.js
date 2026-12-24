// KDS 专线直连探测：复现 main.js 的 _kdsBuild，看上游真实状态与错误体
const http = require('http');
const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const KDS_SALT = 'ahkajfkahlajjaflfakhfakfbuyaozaigaolefuquqikangbuzhu';
function getJson(url) {
  return new Promise((res, rej) => {
    http.get(url, { headers: { 'User-Agent': UA }, timeout: 8000 }, (r) => {
      let d = ''; r.on('data', (c) => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}
function build(cfg, origin) {
  const at = origin.indexOf('@@'); if (at >= 0) origin = origin.slice(0, at);
  const H = String(cfg.host || '').replace(/^https?:\/+/, '').replace(/^\/+/, '');
  const h1 = H + '/' + cfg.key1 + cfg.num1;
  const h2 = H + '/' + cfg.key2 + cfg.num2;
  const b7 = h1;
  let lurl = origin.replace('&pwd=jsdecode', '');
  const id = origin.indexOf('&id=') !== -1 ? origin.substring(origin.indexOf('&id=') + 4).split('&')[0] : origin.substring(origin.indexOf('?id=') + 4).split('&')[0];
  for (const p of [['v.91kds.com/b7', b7], ['v.91kds.com/c7', h2], ['v.91kds.cn/b7', b7], ['v.91kds.cn/c7', h2], ['v.91kds.cn/live1', h1], ['v.91kds.cn/live2', h2], ['utuxx.91kds.cn/live1', h1], ['utuxx.91kds.cn/live2', h2]]) lurl = lurl.split(p[0]).join(p[1]);
  const nwtime = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update(id + cfg.app + KDS_SALT + cfg.version + cfg.mac + nwtime + cfg.ev).digest('hex');
  return lurl + '&app=' + cfg.app + '&version=' + cfg.version + '&mac=' + cfg.mac + '&nwtime=' + nwtime + '&sign=' + sign + '&ev=' + cfg.ev;
}
function raw(url) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const rq = http.get(url, { headers: { 'User-Agent': UA }, timeout: 10000 }, (r) => {
      const code = r.statusCode, loc = r.headers.location || '';
      let d = ''; r.on('data', (c) => { if (d.length < 300) d += c; });
      r.on('end', () => fin({ code, loc, body: d.replace(/\s+/g, ' ').slice(0, 160) }));
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ code: 'TIMEOUT' }); });
    rq.on('error', (e) => fin({ code: 'ERR', body: e.message }));
  });
}
(async () => {
  const cfg = await getJson('http://tvnow-pic.xiaoyouzb.net/00000091host/1.json');
  console.log('cfg', JSON.stringify(cfg));
  const list = [
    ['大兴新闻综合', 'http://v.91kds.com/b7/polyv.m3u8?id=bjdxtv1&pwd=jsdecode'],
    ['平谷电视台', 'http://v.91kds.com/b7/bjpgtv.m3u8?id=bjpgtv1&pwd=jsdecode'],
    ['门头沟电视台', 'http://v.91kds.com/b7/bjmtg.m3u8?id=bjmtg1&pwd=jsdecode'],
    ['怀柔电视台', 'http://v.91kds.com/b7/tianma.m3u8?ip=bjhrtv&id=9&pwd=jsdecode'],
    ['对照-北京新闻', 'http://v.91kds.com/b7/btv1.m3u8?id=btv9&pwd=jsdecode']
  ];
  for (const [n, o] of list) {
    const u = build(cfg, o);
    const r = await raw(u);
    console.log((n + '                ').slice(0, 16), u.includes('121.199.48.54') ? 'AC48' : '??', JSON.stringify(r));
  }
})();
