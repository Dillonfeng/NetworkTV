const http = require('http'), https = require('https'), fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128 Safari/537.36';
function get(u, tmo = 15000) {
  return new Promise((res, rej) => {
    const x = new URL(u); const mod = x.protocol === 'https:' ? https : http;
    const req = mod.request({ hostname: x.hostname, port: x.port || (x.protocol === 'https:' ? 443 : 80), path: x.pathname + x.search, headers: { 'user-agent': UA, accept: '*/*' }, timeout: tmo }, r => res(r));
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', rej); req.end();
  });
}
async function readAll(r) { const p = []; for await (const c of r) p.push(c); return Buffer.concat(p); }
async function fetchList(u) {
  let cur = u, hops = 0;
  while (hops++ < 4) {
    const r = await get(cur, 15000);
    if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.resume(); cur = new URL(r.headers.location, cur).toString(); continue; }
    if (r.statusCode !== 200) { r.resume(); throw new Error('HTTP ' + r.statusCode); }
    const buf = await readAll(r); const text = buf.toString('utf-8');
    if (!text.trimStart().startsWith('#EXTM3U')) throw new Error('not m3u8');
    return { text, base: cur };
  }
  throw new Error('redirects');
}
function parseSegs(text, base) {
  const out = []; let dur = null;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim(); if (!t) continue;
    if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || null; continue; }
    if (t.charAt(0) === '#') continue;
    try { out.push({ u: new URL(t, base).toString(), dur: dur || 6 }); } catch (e) { }
    dur = null;
  }
  return out;
}
(async () => {
  const url = process.argv[2], secs = parseInt(process.argv[3] || '60', 10);
  let done = new Set(), ok = 0, fail = 0, bytes = 0, totalMs = 0, lastOk = Date.now(), maxGap = 0;
  const gaps = [], speeds = [];
  const t0 = Date.now();
  let text = '', base = '';
  while (Date.now() - t0 < secs * 1000) {
    try { const r = await fetchList(url); text = r.text; base = r.base; } catch (e) { fail++; await new Promise(r => setTimeout(r, 1000)); continue; }
    const segs = parseSegs(text, base);
    for (const s of segs) {
      if (done.has(s.u)) continue;
      done.add(s.u);
      const t1 = Date.now();
      try {
        const r = await get(s.u, 20000);
        if (r.statusCode !== 200 && r.statusCode !== 206) { r.resume(); throw new Error('HTTP ' + r.statusCode); }
        const b = await readAll(r);
        if (b.length < 20000) throw new Error('tiny ' + b.length);
        ok++; bytes += b.length; const ms = Date.now() - t1; totalMs += ms;
        speeds.push(Math.round(b.length * 8 / ms));
        const gap = Date.now() - lastOk; gaps.push(gap); if (gap > maxGap) maxGap = gap;
        lastOk = Date.now();
      } catch (e) { fail++; }
    }
    const waitMs = Math.max(500, segs[0] && segs[0].dur ? segs[0].dur * 500 : 2000);
    await new Promise(r => setTimeout(r, waitMs));
  }
  const res = {
    url: url.slice(0, 100), secs,
    okSeg: ok, failSeg: fail,
    okRate: ok + fail ? +(ok / (ok + fail) * 100).toFixed(1) : 0,
    avgKbps: totalMs ? Math.round(bytes * 8 / totalMs) : 0,
    minKbps: speeds.length ? Math.min(...speeds) : 0,
    maxKbps: speeds.length ? Math.max(...speeds) : 0,
    maxGapSec: +(maxGap / 1000).toFixed(1),
    segDur: parseSegs(text, base)[0] ? parseSegs(text, base)[0].dur : null,
    segCount: done.size
  };
  console.log(JSON.stringify(res));
  fs.appendFileSync('G:\\Home PC\\NetworkTV\\data\\_stab.jsonl', JSON.stringify(res) + '\n', 'utf8');
})();
