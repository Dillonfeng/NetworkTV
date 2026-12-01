// 阿里 CDN 全部 CCTV 多轮稳定性测试
const http = require('http'), https = require('https');
const { URL } = require('url');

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
        timeout: timeout || 8000,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept': '*/*', 'Connection': 'close' }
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

async function probeOnce(url) {
  const man = await get(url, 4, 8000);
  if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) return { err: man.error || ('http' + man.status) };
  let base = man.finalUrl;
  let segs = parseSegs(man.body.toString('utf8'), base);
  if (man.body.toString('utf8').includes('#EXT-X-STREAM-INF') && segs.length) {
    const lines = man.body.toString('utf8').split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    if (!child) return { err: 'novariant' };
    const cu = new URL(child, base).href;
    const sub = await get(cu, 4, 8000);
    if (sub.error || sub.status !== 200 || !sub.body) return { err: 'sub' + (sub.error || sub.status) };
    base = sub.finalUrl; segs = parseSegs(sub.body.toString('utf8'), base);
  }
  if (!segs.length) return { err: 'noseg' };
  const take = segs.slice(-2);
  let bytes = 0, durSum = 0, msSum = 0, ok = 0, ttfb = 0, ts = false;
  for (const s of take) {
    const r = await get(s.u, 2, 15000);
    if (r.error || r.status !== 200 || !r.body || r.body.length < 2048) continue;
    bytes += r.body.length; durSum += s.dur; msSum += r.ms; ttfb += r.ttfb; ok++;
    if (r.body[0] === 0x47) ts = true;
  }
  if (!ok) return { err: 'seg' };
  return { ratio: +(durSum * 1000 / Math.max(1, msSum)).toFixed(2), kbps: Math.round(bytes * 8 / Math.max(1, msSum)), ok: ok + '/' + take.length, ts, ttfb: Math.round(ttfb / ok) };
}

const CH = ['cctv1','cctv2','cctv3','cctv4','cctv5','cctv5plus','cctv6','cctv7','cctv8','cctv9',
  'cctv10','cctv11','cctv12','cctv13','cctv14','cctv15','cctv16','cctv17'];
const ROUNDS = 3;

(async () => {
  const base = 'https://piccpndali.v.myalicdn.com/audio/';
  const res = {};
  for (let r = 1; r <= ROUNDS; r++) {
    console.log('\n========== 第 ' + r + ' 轮 ==========');
    const jobs = CH.map(async (c) => {
      const o = await probeOnce(base + c + '_2.m3u8');
      if (!res[c]) res[c] = [];
      res[c].push(o);
      if (o.err) console.log('  ❌ ' + c + '  ' + o.err);
      else console.log('  ✅ ' + c + '  ratio=' + o.ratio + 'x  ' + o.kbps + 'kbps  seg=' + o.ok + '  ttfb=' + o.ttfb + 'ms  ' + (o.ts ? 'TS' : 'FMP4'));
    });
    await Promise.all(jobs);
  }
  console.log('\n\n========== 汇总（min ratio 判定） ==========');
  const stable = [], unstable = [];
  for (const c of CH) {
    const rs = res[c].map(x => x.err ? 0 : x.ratio);
    const mn = Math.min(...rs);
    const line = rs.map(v => v ? v + 'x' : 'FAIL').join(' / ');
    if (mn >= 2) { stable.push(c); console.log('✅ ' + c + '  min=' + mn + 'x   [' + line + ']'); }
    else { unstable.push(c); console.log('⚠️  ' + c + '  min=' + mn + 'x   [' + line + ']'); }
  }
  console.log('\n稳定: ' + stable.join(', '));
  console.log('不稳: ' + unstable.join(', '));
})();
