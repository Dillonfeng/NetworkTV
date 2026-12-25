const http = require('http');
const fs = require('fs');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_class6.json', 'utf8'));
function get(u) {
  return new Promise((resolve) => {
    http.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 Chrome/126' }, timeout: 9000 }, (r) => {
      let d = ''; r.on('data', (c) => d += c); r.on('end', () => resolve({ code: r.statusCode, d }));
    }).on('error', (e) => resolve({ code: -1, d: e.code })).on('timeout', function () { this.destroy(); resolve({ code: 0, d: '' }); });
  });
}
(async () => {
  for (const c of list) {
    const u = (c.streams || [])[0];
    if (!u) { console.log(c.name, 'no url'); continue; }
    const r = await get(u);
    const segs = (r.d.match(/#EXTINF/g) || []).length;
    console.log(c.name, r.code, segs + '片', (r.d || '').slice(0, 40).replace(/\n/g, ' '));
  }
})();
