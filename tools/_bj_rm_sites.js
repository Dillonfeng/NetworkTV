// 北京各区融媒体中心官网域名枚举（仿 bjsytv.cn / funhillrm.cn / yanqingrmzx.com 的命名规律）
// 只对 DNS 能解析的候选抓首页，找直播入口
const dns = require('dns');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

// 已确认的不再重复：顺义 bjsytv.cn、房山 funhillrm.cn、延庆 yanqingrmzx.com
const DIST = [
  ['东城', 'dongcheng', 'dc'], ['西城', 'xicheng', 'xc'], ['朝阳', 'chaoyang', 'cy'],
  ['海淀', 'haidian', 'hd'], ['丰台', 'fengtai', 'ft'], ['石景山', 'shijingshan', 'sjs'],
  ['通州', 'tongzhou', 'tz'], ['昌平', 'changping', 'cp'], ['大兴', 'daxing', 'dx'],
  ['门头沟', 'mentougou', 'mtg'], ['平谷', 'pinggu', 'pg'], ['怀柔', 'huairou', 'hr'],
  ['密云', 'miyun', 'my']
];
function candidates(py, ab) {
  const set = new Set([
    'bj' + ab + 'tv.cn',            // 仿 bjsytv.cn
    'bj' + ab + 'tv.com',
    py + 'rm.cn', py + 'rmzx.cn', py + 'rmt.cn', py + 'tv.cn',
    ab + 'rm.cn', ab + 'rmzx.cn', ab + 'tv.cn', ab + 'rtv.cn',
    py + 'rm.com.cn', py + 'news.cn'
  ]);
  return [...set];
}
function resolve(h) {
  return new Promise((r) => {
    const t = setTimeout(() => r(null), 4000);
    dns.lookup(h, { all: true }, (e, a) => { clearTimeout(t); r(e || !a || !a.length ? null : a.map((x) => x.address).join(',')); });
  });
}
function fetch(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 9000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return fetch(nx, depth + 1).then(fin);
        }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 400000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d, final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const alive = [];
  for (const [cn, py, ab] of DIST) {
    const hits = [];
    for (const h of candidates(py, ab)) {
      const ip = await resolve(h);
      if (ip) { hits.push({ host: h, ip }); console.log('  解析', cn, h, ip); }
    }
    if (!hits.length) { console.log(cn, '无候选解析'); continue; }
    for (const h of hits) {
      const r = await fetch('http://' + h.host + '/');
      if (r.err) { console.log('   ', h.host, 'ERR', r.err); continue; }
      const b = r.body || '';
      const title = (b.match(/<title>([^<]*)/) || [])[1] || '';
      const hasStream = /(m3u8|\.flv|playerJson|livepgc)/i.test(b);
      const hasLive = /直播/.test(b);
      console.log('  站点', cn, h.host, 'HTTP', r.code, 'bytes', b.length, '直播词', hasLive, '流线索', hasStream, 'title:', title.slice(0, 30));
      if (hasLive || hasStream) alive.push({ district: cn, host: h.host, final: r.final, hasStream });
      fs.writeFileSync(path.join(__dirname, '_bj_site_' + h.host.replace(/\W/g, '_') + '.html'), b, 'utf8');
    }
  }
  fs.writeFileSync(path.join(__dirname, '_bj_sites_alive.json'), JSON.stringify(alive, null, 1), 'utf8');
  console.log('=== 有直播线索的站点 ===');
  alive.forEach((a) => console.log(a.district, a.host, a.hasStream ? '含流' : '仅直播词'));
})();
