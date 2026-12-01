// 全央视批量真实播放验证：走本地代理，按播放器节奏拉片，统计卡顿
// 用法: node tools/_verify_all.js [每台秒数=45] [并发=2]
const http = require('http');
const fs = require('fs');
const { URL } = require('url');

const SECS = +(process.argv[2] || 45);
const CONC = +(process.argv[3] || 2);
const PX = (u) => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);

function get(url, timeout) {
  return new Promise((resolve) => {
    let x; try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const t0 = Date.now();
    const req = http.request({ hostname: x.hostname, port: x.port, path: x.pathname + x.search, method: 'GET', timeout: timeout || 25000, headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts), ms: Date.now() - t0 }));
      res.on('error', (e) => resolve({ error: e.message, ms: Date.now() - t0 }));
    });
    req.on('error', (e) => resolve({ error: e.message, ms: Date.now() - t0 }));
    req.on('timeout', () => { req.destroy(); resolve({ error: 'timeout', ms: Date.now() - t0 }); });
    req.end();
  });
}
function unwrap(u) {
  try { const x = new URL(u); if (x.pathname === '/proxy') { const i = x.searchParams.get('u'); if (i && /^https?:\/\//.test(i)) return i; } } catch (e) {}
  return u;
}
function segs(text, base) {
  const out = []; let d = 0;
  for (const l of text.split(/\r?\n/)) {
    const t = l.trim();
    if (t.startsWith('#EXTINF:')) { d = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, base).href; } catch (e) { u = t; }
    out.push({ u: unwrap(u), d }); d = 0;
  }
  return out;
}
function parseChannels() {
  const lines = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t.startsWith('"CCTV-') || !t.endsWith('",')) continue;
    const name = t.slice(1, -2);
    if (!/^CCTV-[0-9+]+$/.test(name)) continue;
    const raw = (lines[i + 5] || '').trim();
    if (!raw.endsWith('"')) continue;
    const v = raw.slice(1, raw.endsWith('",') ? -2 : -1);
    if (v.startsWith('dead:')) continue;
    const urls = v.split('|').filter((u) => /^https?:\/\//.test(u));
    if (urls.length) out.push({ name, urls });
  }
  return out;
}

async function check(ch) {
  for (let si = 0; si < ch.urls.length; si++) {
    const src = ch.urls[si];
    const t0 = Date.now();
    let man = await get(PX(src), 15000);
    if (man.error || man.status !== 200) continue;
    let text = man.body.toString('utf8');
    let base = src;
    if (text.includes('#EXT-X-STREAM-INF')) {
      const ls = text.split(/\r?\n/); let c = null;
      for (let i = 0; i < ls.length; i++) if (ls[i].includes('#EXT-X-STREAM-INF') && ls[i + 1]) { c = ls[i + 1].trim(); break; }
      if (!c) continue;
      base = unwrap(new URL(c, src).href);
      const sub = await get(PX(base), 15000);
      if (sub.status !== 200) continue;
      text = sub.body.toString('utf8');
    }
    let list = segs(text, base);
    if (!list.length) continue;
    const seen = new Set(); let content = 0, played = 0, stalls = 0, fails = 0, maxMs = 0, sums = 0;
    let lastMan = 0; const deadline = t0 + SECS * 1000 + 35000;
    while (content < SECS && Date.now() < deadline) {
      if (Date.now() - lastMan > 4000) {
        lastMan = Date.now();
        const m2 = await get(PX(src), 12000);
        if (m2.status === 200) {
          let t2 = m2.body.toString('utf8'); let b2 = src;
          if (t2.includes('#EXT-X-STREAM-INF')) {
            const ls = t2.split(/\r?\n/);
            for (let i = 0; i < ls.length; i++) if (ls[i].includes('#EXT-X-STREAM-INF') && ls[i + 1]) { b2 = unwrap(new URL(ls[i + 1].trim(), src).href); break; }
            const s2 = await get(PX(b2), 12000); if (s2.status === 200) t2 = s2.body.toString('utf8');
          }
          const fresh = segs(t2, b2).filter((s) => !seen.has(s.u));
          for (const f of fresh) {
            if (content >= SECS) break;
            const r = await get(PX(f.u), 30000);
            if (r.error || r.status !== 200 || !r.body || !r.body.length) { fails++; seen.add(f.u); if (fails >= 5) break; continue; }
            seen.add(f.u); played++; content += f.d; sums += r.ms; if (r.ms > maxMs) maxMs = r.ms;
            if (r.ms > f.d * 1000) stalls++;
            if (fails >= 5) break;
          }
          if (fails >= 5) break;
        }
      } else await new Promise((r) => setTimeout(r, 400));
    }
    const ok = stalls === 0 && fails === 0 && content >= SECS * 0.85;
    return { name: ch.name, ok, srcIdx: si + 1, played, content: +content.toFixed(0), stalls, fails, maxMs, avg: played ? Math.round(sums / played) : 0, total: ch.urls.length };
  }
  return { name: ch.name, ok: false, srcIdx: -1, played: 0, content: 0, stalls: 0, fails: 99, maxMs: 0, avg: 0, total: ch.urls.length };
}

(async () => {
  const chs = parseChannels();
  console.log('央视 ' + chs.length + ' 台，每台 ' + SECS + 's，并发 ' + CONC + '\n');
  const idx = { v: 0 }; const res = [];
  async function worker() {
    while (idx.v < chs.length) {
      const ch = chs[idx.v++];
      const r = await check(ch);
      res.push(r);
      console.log((r.ok ? '✅' : '❌') + ' ' + r.name + '  源#' + r.srcIdx + '/' + r.total + '  ' + r.content + 's  ' + r.played + '片  卡顿' + r.stalls + '  失败' + r.fails + '  最慢' + r.maxMs + 'ms  均' + r.avg + 'ms');
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  const pass = res.filter((r) => r.ok).length;
  console.log('\n===== 通过 ' + pass + '/' + res.length + ' =====');
  const bad = res.filter((r) => !r.ok).map((r) => r.name);
  if (bad.length) console.log('未通过: ' + bad.join(', '));
})();
