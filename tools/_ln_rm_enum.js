// 探测 dlrm.cn 大连融媒平台 + 枚举辽宁各市 <拼音>rm.cn
const http = require('http'), https = require('https'), dns = require('dns'), { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
function resolve(h) {
  return new Promise(r => { const t = setTimeout(() => r(null), 4000); dns.lookup(h, { all: true }, (e, a) => { clearTimeout(t); r(e || !a || !a.length ? null : a.map(x => x.address).join(',')) }) });
}
function get(u, depth) {
  depth = depth || 0;
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 12000, rejectUnauthorized: false }, r => {
        if ([301, 302, 307].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString() } catch (e) { return fin({ err: 'badloc' }) }
          return get(nx, depth + 1).then(fin);
        }
        const ch = []; r.on('data', c => { if (ch.length < 1200) ch.push(c) });
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(ch) }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  console.log('=== A. 辽宁各市 <拼音>rm.cn 枚举 ===');
  const PY = { 沈阳: 'sy', 大连: 'dl', 鞍山: 'as', 抚顺: 'fs', 本溪: 'bx', 丹东: 'dd', 锦州: 'jz', 营口: 'yk', 阜新: 'fx', 辽阳: 'ly', 盘锦: 'pj', 铁岭: 'tl', 朝阳: 'cy', 葫芦岛: 'hld' };
  const alive = [];
  for (const [cn, py] of Object.entries(PY)) {
    for (const h of [py + 'rm.cn', py + 'rm.com.cn', py + 'rmtz.cn']) {
      const ip = await resolve(h);
      if (ip) { console.log('  ✅', cn, h, ip); alive.push([cn, h]); }
    }
  }
  console.log('=== B. dlrm.cn 主站探测 ===');
  for (const h of ['dlrm.cn', 'www.dlrm.cn', 'nginx-dlrm.dlrm.cn']) {
    const r = await get('https://' + h + '/');
    console.log('  ' + h.padEnd(22), r.code || r.err, (r.buf ? r.buf.length : 0) + 'B');
  }
  console.log('=== C. 从 dlrm 模板找接口 ===');
  const r = await get('https://nginx-dlrm.dlrm.cn/dlrm/site2/templateRes/202609/14/269/asset/js/webContent.js');
  if (!r.err && r.buf) {
    const b = r.buf.toString('utf8');
    console.log('  webContent.js', b.length, 'bytes');
    const api = [...new Set(b.match(/["'][^"']{0,80}(?:\/api\/|\.do|\.json|getList|channel|live)[^"']{0,80}["']/gi) || [])];
    api.slice(0, 12).forEach(x => console.log('    API:', x.slice(0, 130)));
  }
})();
