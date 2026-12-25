// 天津16区政府门户批量抓取，找直播/电视流线索
const http = require('http');
const https = require('https');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
const SITES = [
  ['和平', 'www.tjhp.gov.cn'], ['河东', 'www.tjhd.gov.cn'], ['河西', 'www.tjhx.gov.cn'],
  ['南开', 'www.tjnk.gov.cn'], ['河北区', 'www.tjhb.gov.cn'], ['红桥', 'www.tjhq.gov.cn'],
  ['滨海', 'www.tjbh.gov.cn'], ['东丽', 'www.tjdl.gov.cn'], ['西青', 'www.tjxq.gov.cn'],
  ['津南', 'www.tjjn.gov.cn'], ['北辰', 'www.tjbc.gov.cn'], ['武清', 'www.tjwq.gov.cn'],
  ['宝坻', 'www.tjbd.gov.cn'], ['静海', 'www.tjjh.gov.cn'], ['宁河', 'www.tjnh.gov.cn'],
  ['蓟州', 'www.tjjz.gov.cn']
];
function fetch(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 10000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return fetch(nx, depth + 1).then(fin);
        }
        const chunks = []; r.on('data', (c) => { if (chunks.length < 800) chunks.push(c); });
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(chunks), final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  for (const [name, host] of SITES) {
    const r = await fetch('http://' + host + '/');
    if (r.err) { console.log((name + '    ').slice(0, 7), host, '→', r.err); continue; }
    const b = r.buf.toString('utf8');
    const streams = (b.match(/https?:\/\/[^"'\s\\<>]{6,140}\.(?:m3u8|flv)/gi) || []);
    const hasLive = /直播|电视|融媒|手机台/.test(b);
    console.log((name + '    ').slice(0, 7), host, 'HTTP', r.code, 'bytes', String(r.buf.length).padEnd(7),
      '直播词', hasLive ? 'Y' : 'N', '流', streams.length ? streams.slice(0, 2).join(' ') : '-');
  }
})();
