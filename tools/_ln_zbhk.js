// 提取 zbhk.lnyun.com.cn 等直播域名的完整 URL 并实测
const fs = require('fs'), path = require('path'), http = require('http'), https = require('https'), { URL } = require('url');
const OUT = process.argv[2];
const KW = ['zbhk.lnyun.com.cn', 'bdyhsh.bdy.lnyun.com.cn', 'fusion.bdy.lnyun.com.cn', 'server.lncloud.net'];
const files = fs.readdirSync(OUT).filter(f => f.endsWith('.dex')).map(f => path.join(OUT, f));
const urls = new Set();
for (const f of files) {
  const s = fs.readFileSync(f).toString('latin1');
  for (const k of KW) {
    let i = s.indexOf(k), c = 0;
    while (i >= 0 && c < 10) {
      const pre = s.slice(Math.max(0, i - 10), i);
      const proto = pre.includes('https') ? 'https' : 'http';
      const after = s.slice(i + k.length, i + k.length + 120);
      const p = (after.match(/^[/][a-zA-Z0-9._\-/?=&%]{1,100}/) || [''])[0];
      urls.add(proto + '://' + k + (p || '/'));
      i = s.indexOf(k, i + 1); c++;
    }
  }
}
console.log('=== 提取到的地址 ===');
[...urls].forEach(u => console.log('  ', u));

function get(u) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 11)' }, timeout: 12000, rejectUnauthorized: false }, r => {
        const ch = []; r.on('data', c => { if (ch.length < 200) ch.push(c) });
        r.on('end', () => fin({ code: r.statusCode, body: Buffer.concat(ch).toString('utf8') }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  console.log('\n=== 实测 ===');
  for (const u of [...urls].slice(0, 12)) {
    const r = await get(u);
    console.log(' ', u.slice(0, 80), '->', r.code || r.err, (r.body || '').replace(/\s+/g, ' ').slice(0, 110));
  }
})();
