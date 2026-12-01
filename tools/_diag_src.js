// 单源诊断：直连 vs 走代理，逐环节打印
// node tools/_diag_src.js "http://192.151.150.154/live/cctv3hd.m3u8"
const http = require('http'), https = require('https');
const { URL } = require('url');

const target = process.argv[2];
const PX = (u) => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);

function get(url, extra, timeout = 20000, redir = 5) {
  return new Promise((resolve) => {
    let x; try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    const req = lib.request({
      hostname: x.hostname, port: x.port, path: x.pathname + x.search, method: 'GET', timeout,
      headers: Object.assign({ 'User-Agent': 'Mozilla/5.0', 'Accept': '*/*' }, extra || {}),
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redir > 0) {
        res.resume();
        get(new URL(res.headers.location, x).href, extra, timeout, redir - 1).then(resolve);
        return;
      }
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts), ms: Date.now() - t0, hdr: res.headers, finalUrl: url }));
      res.on('error', (e) => resolve({ error: e.message, ms: Date.now() - t0 }));
    });
    req.on('error', (e) => resolve({ error: e.message, ms: Date.now() - t0 }));
    req.on('timeout', () => { req.destroy(); resolve({ error: 'timeout', ms: Date.now() - t0 }); });
    req.end();
  });
}
function segs(text, base) {
  const out = []; let d = 0;
  for (const l of text.split(/\r?\n/)) {
    const t = l.trim();
    if (t.startsWith('#EXTINF:')) { d = parseFloat(t.split(':')[1]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    out.push({ u: new URL(t, base).href, d }); d = 0;
  }
  return out;
}

(async () => {
  console.log('target: ' + target);
  let m = await get(target);
  console.log('[直连 manifest] status=' + m.status + ' ms=' + m.ms + ' bytes=' + (m.body ? m.body.length : 0) + ' err=' + (m.error || ''));
  if (!m.body) return;
  let text = m.body.toString();
  let base = m.finalUrl;
  if (m.finalUrl !== target) console.log('  重定向到: ' + m.finalUrl);
  if (text.includes('#EXT-X-STREAM-INF')) {
    const ls = text.split(/\r?\n/); let c = null;
    for (let i = 0; i < ls.length; i++) if (ls[i].includes('#EXT-X-STREAM-INF') && ls[i + 1]) { c = ls[i + 1].trim(); break; }
    if (c) {
      const cu = new URL(c, base).href;
      console.log('  master -> 变体: ' + cu);
      const s = await get(cu);
      console.log('[直连 变体] status=' + s.status + ' ms=' + s.ms + ' bytes=' + (s.body ? s.body.length : 0));
      if (s.body) { text = s.body.toString(); base = s.finalUrl; }
    }
  }
  const list = segs(text, base);
  console.log('  分片数=' + list.length + ' 首片=' + (list[0] ? list[0].u : 'none'));
  if (!list.length) return;

  // 取最后一个分片直连
  const pick = list[list.length - 1];
  const d = await get(pick.u);
  console.log('[直连 分片] status=' + d.status + ' ms=' + d.ms + ' bytes=' + (d.body ? d.body.length : 0) + ' err=' + (d.error || '') + ' type=' + (d.hdr ? d.hdr['content-type'] : ''));

  // 同片走代理
  const p = await get(PX(pick.u), null, 40000);
  console.log('[代理 分片] status=' + p.status + ' ms=' + p.ms + ' bytes=' + (p.body ? p.body.length : 0) + ' err=' + (p.error || ''));

  // 直连 Range 探测
  const r = await get(pick.u, { range: 'bytes=0-1048575' });
  console.log('[直连 Range] status=' + r.status + ' bytes=' + (r.body ? r.body.length : 0) + ' content-range=' + (r.hdr ? r.hdr['content-range'] : ''));
})();
