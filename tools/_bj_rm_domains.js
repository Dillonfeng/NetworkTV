// 北京区县融媒域名枚举：DNS 解析 + 首页抓取，找 videoplaynew/直播线索
const dns = require('dns');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const PY = { 东城: 'dongcheng', 西城: 'xicheng', 朝阳: 'chaoyang', 海淀: 'haidian', 丰台: 'fengtai', 石景山: 'shijingshan', 通州: 'tongzhou', 昌平: 'changping', 大兴: 'daxing', 顺义: 'shunyi', 房山: 'fangshan', 门头沟: 'mentougou', 平谷: 'pinggu', 怀柔: 'huairou', 密云: 'miyun', 延庆: 'yanqing' };
function resolve(h) {
  return new Promise((r) => dns.lookup(h, { all: true, timeout: 5000 }, (e, a) => r(e ? null : a.map((x) => x.address).join(','))));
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
          r.resume();
          let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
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
  const hosts = [];
  for (const [cn, py] of Object.entries(PY)) {
    hosts.push([cn + '-rmzx', py + 'rmzx.com']);
    hosts.push([cn + '-rm', py + 'rm.com']);
    hosts.push([cn + '-rtv', py + 'rtv.com']);
    hosts.push([cn + '-tv', py + 'tv.com.cn']);
  }
  for (const [tag, h] of hosts) {
    const ip = await resolve(h);
    if (!ip) continue;
    console.log((tag + '              ').slice(0, 16), (h + '                        ').slice(0, 26), ip);
    const r = await fetch('http://' + h + '/');
    if (r.err) { console.log('   http:', r.err); continue; }
    const b = r.body || '';
    const hit = /(videoplaynew|m3u8|\.flv)/i.test(b);
    console.log('   HTTP', r.code, 'bytes', b.length, 'streamHint', hit, r.final);
  }
})();
