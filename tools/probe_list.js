const http = require('http'), https = require('https'), fs = require('fs'), crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128 Safari/537.36';
function get(u, extra = {}) {
  return new Promise((res, rej) => {
    let x; try { x = new URL(u); } catch (e) { return rej(e); }
    const mod = x.protocol === 'https:' ? https : http;
    const req = mod.request({ hostname: x.hostname, port: x.port || (x.protocol === 'https:' ? 443 : 80), path: x.pathname + x.search, headers: Object.assign({ 'user-agent': UA, accept: '*/*' }, extra), timeout: 12000 }, (r) => res(r));
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', rej); req.end();
  });
}
async function readAll(r) { const p = []; for await (const c of r) p.push(c); return Buffer.concat(p); }
async function fetchList(u) {
  let cur = u, hops = 0;
  while (hops++ < 4) {
    const r = await get(cur);
    if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.resume(); cur = new URL(r.headers.location, cur).toString(); continue; }
    if (r.statusCode !== 200) { r.resume(); throw new Error('HTTP ' + r.statusCode); }
    const buf = await readAll(r);
    const text = buf.toString('utf-8');
    if (!text.trimStart().startsWith('#EXTM3U')) throw new Error('not m3u8 len=' + buf.length);
    return { text, base: cur };
  }
  throw new Error('too many redirects');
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
async function one(u) {
  const t0 = Date.now();
  try {
    let { text, base } = await fetchList(u);
    // master：取第一个码率另一个清单再拉，避免拿到 master 当媒体
    if (text.includes('#EXT-X-STREAM-INF')) {
      const lines = text.split(/\r?\n/).map(x => x.trim()).filter(x => x && x[0] !== '#');
      if (lines.length) { const sub = new URL(lines[0], base).toString(); const r2 = await fetchList(sub); text = r2.text; base = r2.base; }
    }
    const segs = parseSegs(text, base);
    if (!segs.length) throw new Error('no-seg');
    const seg = segs[Math.max(0, segs.length - 2)];
    const t1 = Date.now();
    const r = await get(seg.u, { range: 'bytes=0-' });
    if (r.statusCode !== 200 && r.statusCode !== 206) { r.resume(); throw new Error('seg HTTP ' + r.statusCode); }
    const buf = await readAll(r);
    if (!buf.length) throw new Error('seg empty');
    const head = buf.slice(0, 200).toString('latin1');
    if (head.startsWith('#EXTM3U') || /^<html|^<!doctype|^\{"|^\{"code/i.test(buf.slice(0, 40).toString('utf-8').trim())) throw new Error('not-media');
    const ms = Math.max(1, Date.now() - t1);
    return { url: u, ok: true, segs: segs.length, segDur: seg.dur, segKB: Math.round(buf.length / 1024), kbps: Math.round(buf.length * 8 / ms), md5: crypto.createHash('md5').update(buf.slice(0, 400 * 1024)).digest('hex').slice(0, 12), ms, totalMs: Date.now() - t0, finalBase: base.slice(0, 120) };
  } catch (e) { return { url: u, ok: false, reason: e.message, ms: Date.now() - t0 }; }
}
(async () => {
  const list = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const u of list) { const r = await one(u); out.push(r); console.log((r.ok ? 'OK ' : 'NG ') + (r.ok ? r.kbps + 'kbps ' + r.segKB + 'KB md5=' + r.md5 + ' ' + r.ms + 'ms' : r.reason) + '  ' + u.slice(0, 90)); }
  const f = process.argv[3] || 'G:\\Home PC\\NetworkTV\\data\\_probe_list.json';
  fs.writeFileSync(f, JSON.stringify(out, null, 1), 'utf8');
})();
