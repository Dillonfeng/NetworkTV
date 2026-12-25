const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const s = fs.readFileSync('E:/Home PC/NetworkTV/tv_ui.html', 'utf8');
const ch = eval(s.match(/var CH=([\s\S]*?)\n\s*var /)[1]);
const list = ch.filter((c) => c[2] === '河南').map((c) => ({ name: c[0], src: String(c[5]).split('|')[0] }));
function head(u, depth) {
  depth = depth || 0;
  return new Promise((resolve) => {
    let url; try { url = new URL(u); } catch (e) { return resolve({ code: -1, why: 'bad' }); }
    const mod = url.protocol === 'https:' ? https : http;
    const r = mod.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 8000, rejectUnauthorized: false }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 3) {
        res.resume();
        return resolve(head(new URL(res.headers.location, u).href, depth + 1));
      }
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ code: res.statusCode, body: Buffer.concat(chunks).toString('utf8').slice(0, 200) }));
      res.on('close', () => resolve({ code: res.statusCode, body: Buffer.concat(chunks).toString('utf8').slice(0, 200) }));
    });
    r.on('timeout', () => { r.destroy(); resolve({ code: 0, why: 'timeout' }); });
    r.on('error', (e) => resolve({ code: -1, why: e.code || e.message }));
  });
}
(async () => {
  for (const c of list) {
    if (/127\.0\.0\.1/.test(c.src)) { console.log('代理\t' + c.name); continue; }
    const r = await head(c.src);
    console.log((r.code === 200 && /#EXTM3U/.test(r.body || '') ? 'OK' : 'FAIL') + '\t' + c.name + '\t' + (r.why || r.code) + '\t' + c.src.slice(0, 60));
  }
})();
