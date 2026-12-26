// 统计 CH 中 /kds 条目并实测 2 条，判断 91kds 专线是否整体失效
const fs = require('fs'), http = require('http'), https = require('https');
const h = fs.readFileSync('tv_ui.html', 'utf8');
const i = h.indexOf('var CH=');
const st = h.indexOf('[', i);
let d = 0, k = st;
for (; k < h.length; k++) { const c = h[k]; if (c === '[') d++; else if (c === ']') { d--; if (!d) break } }
const arr = new Function('return ' + h.slice(st, k + 1))();
const list = arr.filter(x => String(x[5]).includes('/kds?'));
console.log('CH 中 /kds 条目数:', list.length, '/ 总', arr.length);
list.slice(0, 10).forEach(x => console.log('  ' + x[0] + ' | ' + String(x[5]).slice(0, 80)));

function one(u, to) {
  return new Promise(res => {
    let done = false; const fin = o => { if (!done) { done = true; res(o) } };
    let r;
    try { r = (u.startsWith('https') ? https : http).get(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: to || 10000, rejectUnauthorized: false }, x => {
      const ch = []; x.on('data', c => { if (ch.length < 40) ch.push(c) }); x.on('end', () => fin({ code: x.statusCode, body: Buffer.concat(ch), loc: x.headers.location }));
    }); } catch (e) { return fin({ code: 0, err: e.message }) }
    r.on('timeout', () => { try { r.destroy() } catch (e) {}; fin({ code: 0, err: 'timeout' }) });
    r.on('error', e => fin({ code: 0, err: e.message }));
  });
}
(async () => {
  console.log('\n=== 实测 CH 里 3 条 /kds（经本地 8321 代理，若代理未起则跳过） ===');
  for (const x of list.slice(0, 3)) {
    const r = await one(String(x[5]));
    console.log('  ' + x[0], r.code || r.err, (r.loc || '').slice(0, 90), (r.body || '').toString('utf8').replace(/\s+/g, ' ').slice(0, 60));
  }
})();
