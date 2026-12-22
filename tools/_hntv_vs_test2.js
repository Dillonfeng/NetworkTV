const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
function get(u, depth) {
  depth = depth || 0;
  return new Promise((resolve, reject) => {
    const url = new URL(u);
    const mod = url.protocol === 'https:' ? https : http;
    const r = mod.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36', Referer: 'https://static.hntv.tv/' }, timeout: 12000, rejectUnauthorized: false }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 5) { res.resume(); return resolve(get(new URL(res.headers.location, u).href, depth + 1)); }
      const ch = []; res.on('data', (c) => ch.push(c));
      res.on('end', () => resolve({ code: res.statusCode, buf: Buffer.concat(ch), url: u, ct: res.headers['content-type'] }));
    });
    r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
    r.on('error', reject);
  });
}
function lines(t) { return t.trim().split(/\r?\n/).filter((l) => l && !l.startsWith('#')); }
async function probe(name, s) {
  let r = await get(s);
  let txt = r.buf.toString('utf8');
  if (/#EXT-X-STREAM-INF/.test(txt)) {
    const v = new URL(lines(txt)[0], r.url).href;
    r = await get(v); txt = r.buf.toString('utf8');
  }
  const segs = (txt.match(/#EXTINF/g) || []).length;
  const last = lines(txt).pop();
  let kbps = 0, bytes = 0;
  if (last) { const seg = await get(new URL(last, r.url).href); bytes = seg.buf.length; kbps = Math.round(bytes * 8 / 1000 / 10); }
  return { name, ok: r.code === 200 && segs > 0, code: r.code, segs, kbps };
}
(async () => {
  for (const c of list) {
    const s = (c.video_streams || [])[0] || (c.streams || [])[0];
    try { const p = await probe(c.name, s); console.log((p.ok ? 'OK' : 'FAIL') + '\t' + c.name + '\t' + p.code + '\t' + p.segs + '片\t~' + p.kbps + 'kbps'); }
    catch (e) { console.log('ERR\t' + c.name + '\t' + (e.code || e.message)); }
  }
})();
