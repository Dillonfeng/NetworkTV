// 探测 fzyun.io 媒体平台（可能是辽宁全省融媒统一供应商）
const https = require('https'), http = require('http'), dns = require('dns'), { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
function resolve(h) { return new Promise(r => { const t = setTimeout(() => r(null), 4000); dns.lookup(h, { all: true }, (e, a) => { clearTimeout(t); r(e || !a || !a.length ? null : a.map(x => x.address).join(',')) }) }) }
function get(u) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 10000, rejectUnauthorized: false }, r => {
        const ch = []; r.on('data', c => { if (ch.length < 400) ch.push(c) });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '', text: Buffer.concat(ch).toString('utf8') }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const hosts = ['wan-mediax.devx.fzyun.io', 'fzyun.io', 'www.fzyun.io', 'mediax.fzyun.io', 'devx.fzyun.io'];
  for (const h of hosts) {
    const ip = await resolve(h);
    console.log((h + '                        ').slice(0, 26), ip || 'NX');
    if (!ip) continue;
    for (const p of ['/', '/api/', '/api/channel/list', '/api/live/list']) {
      const r = await get('https://' + h + p);
      const body = (r.text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 90);
      console.log('   ' + p.padEnd(20), r.code || r.err, (r.ct || '').slice(0, 20).padEnd(20), body);
    }
  }
})();
