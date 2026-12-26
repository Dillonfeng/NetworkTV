// 辽宁14市政府门户批量抓，找直播/电视入口
const http = require('http'), https = require('https'), { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
const SITES = [
  ['沈阳', 'www.shenyang.gov.cn'], ['大连', 'www.dl.gov.cn'], ['鞍山', 'www.anshan.gov.cn'],
  ['抚顺', 'www.fushun.gov.cn'], ['本溪', 'www.benxi.gov.cn'], ['丹东', 'www.dandong.gov.cn'],
  ['锦州', 'www.jz.gov.cn'], ['营口', 'www.yingkou.gov.cn'], ['阜新', 'www.fuxin.gov.cn'],
  ['辽阳', 'www.liaoyang.gov.cn'], ['盘锦', 'www.panjin.gov.cn'], ['铁岭', 'www.tieling.gov.cn'],
  ['朝阳', 'www.chaoyang.gov.cn'], ['葫芦岛', 'www.hld.gov.cn']
];
function fetch(u, depth) {
  depth = depth || 0;
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 10000, rejectUnauthorized: false }, r => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString() } catch (e) { return fin({ err: 'badloc' }) }
          return fetch(nx, depth + 1).then(fin);
        }
        const ch = []; r.on('data', c => { if (ch.length < 900) ch.push(c) });
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(ch) }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const [name, host] of SITES) {
    let r = await fetch('https://' + host + '/');
    if (r.err) r = await fetch('http://' + host + '/');
    if (r.err) { console.log((name + '      ').slice(0, 6), host.padEnd(24), '→', r.err); continue }
    const b = r.buf.toString('utf8');
    const streams = b.match(/https?:\/\/[^"'\s\\<>]{6,140}\.(?:m3u8|flv)/gi) || [];
    const lre = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]{0,30}?)<\/a>/gi;
    let m; const liveLinks = [];
    while ((m = lre.exec(b))) {
      const t = m[2].replace(/<[^>]+>/g, '').trim();
      if (/直播|电视|融媒|广电/.test(t)) liveLinks.push(t.slice(0, 12) + '→' + m[1].slice(0, 60));
    }
    console.log((name + '      ').slice(0, 6), host.padEnd(24), 'HTTP', r.code, String(r.buf.length).padEnd(7),
      '流', streams.length, '直播链', liveLinks.length);
    streams.slice(0, 2).forEach(x => console.log('     STREAM:', x));
    liveLinks.slice(0, 3).forEach(x => console.log('     LINK:', x));
  }
})();
