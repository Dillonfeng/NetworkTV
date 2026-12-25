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
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 4) { res.resume(); return resolve(get(new URL(res.headers.location, u).href, depth + 1)); }
      const ch = []; res.on('data', (c) => ch.push(c));
      res.on('end', () => resolve({ code: res.statusCode, buf: Buffer.concat(ch), url: u }));
    });
    r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
    r.on('error', reject);
  });
}
(async () => {
  for (const c of list) {
    const s = (c.video_streams || [])[0] || (c.streams || [])[0];
    if (!s) { console.log('NOURL\t' + c.name); continue; }
    try {
      const r = await get(s);
      const txt = r.buf.toString('utf8');
      const segs = (txt.match(/#EXTINF/g) || []).length;
      const last = txt.trim().split(/\r?\n/).filter((l) => l && !l.startsWith('#')).pop() || '';
      let kbps = 0;
      if (last) { const seg = await get(new URL(last, r.url).href); kbps = Math.round(seg.buf.length * 8 / 1000 / 10); }
      const host = new URL(s).host;
      console.log((r.code === 200 && segs ? 'OK' : 'FAIL') + '\t' + c.name + '\t' + host + '\t' + r.code + '\t' + segs + '片\t~' + kbps + 'kbps');
    } catch (e) { console.log('ERR\t' + c.name + '\t' + (e.code || e.message)); }
  }
})();
