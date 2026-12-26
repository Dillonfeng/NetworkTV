// 打印咪咕辽宁卫视的 master/variant 结构
const http = require('http');
function get(u) {
  return new Promise(res => {
    http.get(u, { timeout: 12000 }, r => {
      let d = ''; r.on('data', c => d += c); r.on('end', () => res({ code: r.statusCode, body: d, loc: r.headers.location }));
    }).on('error', e => res({ err: e.message }));
  });
}
(async () => {
  let u = 'http://127.0.0.1:8321/migu?pid=630291707';
  for (let i = 0; i < 4; i++) {
    const r = await get(u);
    console.log('\n=== [' + i + '] ' + r.code + ' ' + u.slice(0, 110));
    if (r.loc) { console.log('  →', r.loc.slice(0, 140)); u = r.loc.startsWith('http') ? r.loc : new URL(r.loc, u).href; continue }
    const b = r.body || '';
    console.log(b.slice(0, 900));
    if (!/^#EXTM3U/.test(b.trim())) break;
    if (!/EXT-X-STREAM-INF/.test(b)) break;
    const first = b.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'))[0];
    u = new URL(first, u).href;
  }
})();
