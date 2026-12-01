// 按"连续播放余量"选源：低码率优先，连续拉 5 分片实测
const fs = require('fs');
const http = require('http'), https = require('https');
const { URL } = require('url');

const good = JSON.parse(fs.readFileSync('tools/_vps_verified.json', 'utf8'));
const map = {
  cctv1hd: 'CCTV-1', cctv2hd: 'CCTV-2', cctv3hd: 'CCTV-3', cctv4hd: 'CCTV-4', cctv5hd: 'CCTV-5',
  cctv5p: 'CCTV-5+', cctv6hd: 'CCTV-6', cctv7hd: 'CCTV-7', cctv8hd: 'CCTV-8', cctv9hd: 'CCTV-9',
  cctv10hd: 'CCTV-10', cctv11hd: 'CCTV-11', cctv12hd: 'CCTV-12', cctv13hd: 'CCTV-13',
  cctv14hd: 'CCTV-14', cctv15hd: 'CCTV-15', cctv16hd: 'CCTV-16', cctv17hd: 'CCTV-17'
};

function get(url, maxRedir, timeout) {
  return new Promise((resolve) => {
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    let r;
    try {
      r = lib.request({
        method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
        timeout: timeout || 12000, headers: { 'User-Agent': 'Mozilla/5.0', 'Connection': 'close' }
      }, (msg) => {
        if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && maxRedir > 0) {
          msg.resume(); get(new URL(msg.headers.location, x).href, maxRedir - 1, timeout).then(resolve); return;
        }
        const c = []; let n = 0;
        msg.on('data', d => { n += d.length; c.push(d); });
        msg.on('end', () => resolve({ status: msg.statusCode, body: Buffer.concat(c), size: n, finalUrl: url, ms: Date.now() - t0 }));
        msg.on('error', () => resolve({ error: 'stremerr' }));
      });
    } catch (e) { return resolve({ error: e.message }); }
    r.on('error', e => resolve({ error: e.message }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout' }); });
    r.end();
  });
}
function parseSegs(text, baseUrl) {
  const out = []; let dur = 0;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, baseUrl).href; } catch (e) { u = t; }
    out.push({ u, dur }); dur = 0;
  }
  return out;
}

// 连续拉 n 片，返回余量
async function streaming(url, n) {
  const man = await get(url, 4, 10000);
  if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) return { err: 'man' };
  const text = man.body.toString('utf8');
  let base = man.finalUrl, segs = parseSegs(text, base);
  if (text.includes('#EXT-X-STREAM-INF') && segs.length) {
    const lines = text.split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    if (!child) return { err: 'novariant' };
    const sub = await get(new URL(child, base).href, 4, 10000);
    if (sub.error || sub.status !== 200 || !sub.body) return { err: 'sub' };
    base = sub.finalUrl; segs = parseSegs(sub.body.toString('utf8'), base);
  }
  if (!segs.length) return { err: 'noseg' };
  const stack = segs.slice(-n);
  let content = 0, ms = 0, bytes = 0, fails = 0, maxSegMs = 0;
  for (const s of stack) {
    const r = await get(s.u, 2, 30000);
    if (r.error || r.status !== 200) { fails++; continue; }
    content += s.dur; ms += r.ms; bytes += r.size;
    if (r.ms > maxSegMs) maxSegMs = r.ms;
  }
  if (!content || !ms) return { err: 'allfail' };
  return {
    margin: +(content * 1000 / ms).toFixed(2),
    fails,
    maxSegMs,
    avgKbps: Math.round(bytes * 8 / ms)
  };
}

(async () => {
  const byCh = {};
  for (const g of good) { const n = map[g.c]; if (n) (byCh[n] = byCh[n] || []).push(g); }
  const out = {};
  const order = Object.keys(map).map(k => map[k]);
  for (const ch of order) {
    const cands = (byCh[ch] || []).filter(c => c.kbps <= 1800).sort((a, b) => a.kbps - b.kbps).slice(0, 4);
    if (!cands.length) { console.log(ch + ': 无低码率候选'); continue; }
    console.log('\n' + ch + ' 测 ' + cands.length + ' 个低码率源');
    const scored = [];
    for (const c of cands) {
      const r = await streaming(c.url, 5);
      if (r.err) { console.log('   ❌ ' + c.url + '  ' + r.err); continue; }
      console.log('   ' + r.margin + 'x  ' + r.avgKbps + 'kbps  fails=' + r.fails + '  maxSeg=' + r.maxSegMs + 'ms  ' + c.url);
      if (r.fails === 0) scored.push({ ...c, margin: r.margin, maxSegMs: r.maxSegMs });
    }
    scored.sort((a, b) => b.margin - a.margin);
    if (!scored.length) { console.log('   ⚠️ 该台无零失败源'); continue; }
    out[ch] = scored.slice(0, 3).map(s => ({ url: s.url, ratio: s.margin, res: s.res, host: s.h }));
    console.log('   → 主源: ' + scored[0].url + ' (' + scored[0].margin + 'x)');
  }
  fs.writeFileSync('tools/_cctv_multisrc_v2.json', JSON.stringify(out, null, 2));
  console.log('\n已写 tools/_cctv_multisrc_v2.json，覆盖 ' + Object.keys(out).length + ' 台');
})();
