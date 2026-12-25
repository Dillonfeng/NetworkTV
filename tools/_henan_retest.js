// 复测 scan2 里的非 404 失败源（DNS 抖动/超时），每源最多 3 次
const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const j = require('E:/Home PC/NetworkTV/tools/_henan_scan2.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(u, depth) {
  depth = depth || 0;
  return new Promise((resolve, reject) => {
    let url; try { url = new URL(u); } catch (e) { return reject(new Error('bad')); }
    const mod = url.protocol === 'https:' ? https : http;
    const r = mod.get(url, { headers: { 'User-Agent': UA }, timeout: 12000, rejectUnauthorized: false }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && depth < 4) { res.resume(); return resolve(get(new URL(res.headers.location, u).href, depth + 1)); }
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ code: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
      res.on('close', () => resolve({ code: res.statusCode, text: Buffer.concat(chunks).toString('utf8') }));
    });
    r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
    r.on('error', (e) => reject(e));
  });
}
async function try3(url) {
  let last = '';
  for (let i = 0; i < 3; i++) {
    try {
      const r = await get(url);
      if (r.code === 200 && /^#EXTM3U/.test(r.text.trim())) return { ok: true, code: 200 };
      last = 'HTTP ' + r.code;
      if (r.code >= 400 && r.code < 500 && r.code !== 403) return { ok: false, code: r.code, why: last };
    } catch (e) { last = e.code || e.message; }
    await new Promise((r) => setTimeout(r, 700));
  }
  return { ok: false, why: last };
}
(async () => {
  const cand = j.res.filter((r) => !r.ok && !/^HTTP 404/.test(r.why) && !/^HTTP 403/.test(r.why));
  const out = [];
  for (const c of cand) out.push(Object.assign({ name: c.name, src: c.src }, await try3(c.src)));
  const ok = out.filter((r) => r.ok);
  console.log('复测', cand.length, '个源，恢复', ok.length);
  [...new Set(ok.map((r) => r.name))].forEach((n) => console.log('  OK', n, ok.filter((r) => r.name === n)[0].src));
  fs.writeFileSync('E:/Home PC/NetworkTV/tools/_henan_retest.json', JSON.stringify(out, null, 1), 'utf8');
})();
