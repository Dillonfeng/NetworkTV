// 探测 221.226.51.220 国内源全套频道
const http = require('http'), https = require('https');
const { URL } = require('url');

function get(url, timeout) {
  return new Promise((resolve) => {
    let x; try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now(); let r;
    r = lib.request({ method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search, timeout: timeout || 10000,
      headers: { 'User-Agent': 'Mozilla/5.0', Connection: 'close' } }, (msg) => {
      if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location) {
        msg.resume(); get(new URL(msg.headers.location, x).href, timeout).then(resolve); return;
      }
      const c = []; let n = 0;
      msg.on('data', d => { n += d.length; c.push(d); });
      msg.on('end', () => resolve({ status: msg.statusCode, body: Buffer.concat(c), size: n, ms: Date.now() - t0, finalUrl: url }));
    });
    r.on('error', e => resolve({ error: e.message }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout' }); });
    r.end();
  });
}
function segs(text, base) {
  const out = []; let dur = 0;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, base).href; } catch (e) { u = t; }
    out.push({ u, dur }); dur = 0;
  }
  return out;
}
async function test(n) {
  const url = 'http://221.226.51.220:50081/newlive/live/hls/' + n + '/live.m3u8';
  const man = await get(url, 8000);
  if (man.error || man.status !== 200 || !man.body) return { n, ok: false, why: man.error || man.status };
  const ss = segs(man.body.toString('utf8'), man.finalUrl);
  if (!ss.length) return { n, ok: false, why: '无分片' };
  const seen = new Set(); let content = 0, ms = 0, bytes = 0, maxSeg = 0, fails = 0;
  while (content < 12) {
    const man2 = await get(url, 8000);
    if (man2.status !== 200 || !man2.body) { fails++; if (fails > 2) break; continue; }
    const fr = segs(man2.body.toString('utf8'), man2.finalUrl).filter(s => !seen.has(s.u));
    if (!fr.length) { await new Promise(r => setTimeout(r, 500)); continue; }
    const p = fr[fr.length - 1];
    const s = await get(p.u, 20000);
    if (s.status !== 200 || !s.size) { fails++; seen.add(p.u); continue; }
    if (s.ms > 14000) return { n, ok: false, why: '单片' + s.ms + 'ms' };
    seen.add(p.u); content += p.dur; ms += s.ms; bytes += s.size;
    if (s.ms > maxSeg) maxSeg = s.ms;
  }
  const margin = ms > 0 ? +(content * 1000 / ms).toFixed(2) : 0;
  return { n, ok: margin >= 1.25 && fails === 0, why: margin + 'x ' + Math.round(bytes * 8 / ms) + 'kbps maxSeg=' + maxSeg, margin };
}
(async () => {
  const args = process.argv.slice(2);
  const range = args.length ? args.map(Number) : Array.from({ length: 24 }, (_, i) => i + 1);
  const res = [];
  let i = 0;
  async function w() { while (i < range.length) { const n = range[i++]; const r = await test(n); res.push(r); console.log((r.ok ? '✅' : '❌') + ' hls/' + n + '  ' + r.why); } }
  await Promise.all(Array.from({ length: 1 }, w));
  const good = res.filter(r => r.ok).sort((a, b) => b.margin - a.margin);
  console.log('\n可用编号: ' + good.map(r => r.n + '(' + r.margin + 'x)').join(', '));
})();

