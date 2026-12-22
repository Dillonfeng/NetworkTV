const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
function get(u, depth) {
  depth = depth || 0;
  return new Promise((resolve, reject) => {
    let url; try { url = new URL(u); } catch (e) { return reject(new Error('bad')); }
    const mod = url.protocol === 'https:' ? https : http;
    const r = mod.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 10000, rejectUnauthorized: false }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 4) { res.resume(); return resolve(get(new URL(res.headers.location, u).href, depth + 1)); }
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ code: res.statusCode, text: Buffer.concat(chunks).toString('utf8'), url: u }));
      res.on('close', () => resolve({ code: res.statusCode, text: Buffer.concat(chunks).toString('utf8'), url: u }));
    });
    r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
    r.on('error', reject);
  });
}
(async () => {
  for (const c of list) {
    const s = (c.streams || [])[0];
    if (!s) { console.log('NOURL\t' + c.name); continue; }
    try {
      const r = await get(s);
      const segs = (r.text.match(/#EXTINF/g) || []).length;
      const last = r.text.trim().split(/\r?\n/).filter((l) => l && !l.startsWith('#')).pop() || '';
      let kb = 0, dur = 10;
      if (last) {
        const seg = await get(new URL(last, r.url).href);
        kb = Math.round(seg.text.length * 8 / 1000);
      }
      console.log((r.code === 200 && segs ? 'OK' : 'FAIL') + '\t' + c.name + '\t' + r.code + '\t' + segs + '片\t' + kb + 'kbps');
    } catch (e) { console.log('ERR\t' + c.name + '\t' + (e.code || e.message)); }
  }
})();
