// 最佳源 3 轮稳定性验证
const http = require('http'), https = require('https');
const { URL } = require('url');

const BEST = [
  ['CCTV-1',  'http://198.204.228.26/live/cctv1hd.m3u8'],
  ['CCTV-2',  'http://198.204.228.26/live/cctv2hd.m3u8'],
  ['CCTV-3',  'http://192.151.150.154/live/cctv3hd.m3u8'],
  ['CCTV-4',  'http://198.204.228.26/live/cctv4hd.m3u8'],
  ['CCTV-5',  'http://63.141.230.178:82/gslb/zbdq5.m3u8?id=cctv5hd'],
  ['CCTV-5+', 'http://198.204.228.26/live/cctv5p.m3u8'],
  ['CCTV-6',  'http://198.204.228.26/live/cctv6hd.m3u8'],
  ['CCTV-7',  'http://63.141.230.178:82/gslb/zbdq5.m3u8?id=cctv7hd'],
  ['CCTV-8',  'http://74.91.26.218:82/live/cctv8hd.m3u8'],
  ['CCTV-9',  'http://74.91.26.218:82/live/cctv9hd.m3u8'],
  ['CCTV-10', 'http://198.204.228.26/live/cctv10hd.m3u8'],
  ['CCTV-11', 'http://74.91.26.218:82/live/cctv11hd.m3u8'],
  ['CCTV-12', 'http://63.141.230.178:82/gslb/zbdq5.m3u8?id=cctv12hd'],
  ['CCTV-13', 'http://63.141.230.178:82/gslb/zbdq5.m3u8?id=cctv13hd'],
  ['CCTV-14', 'http://192.151.150.154/live/cctv14hd.m3u8'],
  ['CCTV-15', 'http://74.91.26.218:82/live/cctv15hd.m3u8'],
  ['CCTV-16', 'http://74.91.26.218:82/live/cctv16hd.m3u8'],
  ['CCTV-17', 'http://74.91.26.218:82/live/cctv17hd.m3u8'],
];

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
        timeout: timeout || 8000, headers: { 'User-Agent': 'Mozilla/5.0', 'Connection': 'close' }
      }, (msg) => {
        if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && maxRedir > 0) {
          msg.resume(); get(new URL(msg.headers.location, x).href, maxRedir - 1, timeout).then(resolve); return;
        }
        const c = []; let firstAt = null;
        msg.on('data', d => { if (!firstAt) firstAt = Date.now(); c.push(d); });
        msg.on('end', () => resolve({ status: msg.statusCode, body: Buffer.concat(c), finalUrl: url, ttfb: firstAt ? firstAt - t0 : -1, ms: Date.now() - t0 }));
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
async function probe(url) {
  const man = await get(url, 4, 8000);
  if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) return { err: man.error || ('http' + man.status) };
  const text = man.body.toString('utf8');
  let base = man.finalUrl, segs = parseSegs(text, base);
  if (text.includes('#EXT-X-STREAM-INF') && segs.length) {
    const lines = text.split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    if (!child) return { err: 'novariant' };
    const sub = await get(new URL(child, base).href, 4, 8000);
    if (sub.error || sub.status !== 200 || !sub.body) return { err: 'sub' + (sub.error || sub.status) };
    base = sub.finalUrl; segs = parseSegs(sub.body.toString('utf8'), base);
  }
  if (!segs.length) return { err: 'noseg' };
  const take = segs.slice(-2);
  let bytes = 0, durSum = 0, msSum = 0, ok = 0;
  for (const s of take) {
    const r = await get(s.u, 2, 15000);
    if (r.error || r.status !== 200 || !r.body || r.body.length < 2048) continue;
    bytes += r.body.length; durSum += s.dur; msSum += r.ms; ok++;
  }
  if (!ok) return { err: 'seg' };
  return { ratio: +(durSum * 1000 / Math.max(1, msSum)).toFixed(2), ok: ok + '/' + take.length };
}

(async () => {
  const acc = {};
  BEST.forEach(([n]) => acc[n] = []);
  for (let r = 1; r <= 3; r++) {
    console.log('\n===== 第 ' + r + ' 轮 =====');
    let i = 0;
    const worker = async () => {
      while (i < BEST.length) {
        const my = i++;
        const [n, u] = BEST[my];
        const o = await probe(u);
        acc[n].push(o.err ? 0 : o.ratio);
        console.log((o.err ? '❌' : '✅') + ' ' + n + '  ' + (o.err || (o.ratio + 'x  seg=' + o.ok)));
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (r < 3) await new Promise(x => setTimeout(x, 1500));
  }
  console.log('\n\n===== 3 轮汇总 =====');
  let allGood = true;
  for (const [n] of BEST) {
    const rs = acc[n], mn = Math.min(...rs);
    const ok = mn >= 1.2;
    if (!ok) allGood = false;
    console.log((ok ? '✅' : '⚠️') + ' ' + n + '  min=' + mn + 'x  [' + rs.map(v => v ? v + 'x' : 'FAIL').join(' / ') + ']');
  }
  console.log('\n' + (allGood ? '✅ 全部 18 台 3 轮稳定，可以写入' : '⚠️ 有台不稳定，需换备源'));
})();
