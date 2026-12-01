// 多 host CCTV 全覆盖验证：ratio + ffprobe 视频流
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http'), https = require('https');
const { spawn } = require('child_process');
const { URL } = require('url');

const FF = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');
const CONC = 6;

const HOSTS = {
  '198.204.228.26': n => 'http://198.204.228.26/live/' + n + '.m3u8',
  '74.91.26.218': n => 'http://74.91.26.218:82/live/' + n + '.m3u8',
  '192.151.150.154': n => 'http://192.151.150.154/live/' + n + '.m3u8',
  '63.141.230.178': n => 'http://63.141.230.178:82/gslb/zbdq5.m3u8?id=' + n,
  '38.75.136.137': n => 'http://38.75.136.137:98/gslb/dsdqca/' + n + '.m3u8?auth=test20251009',
};
const CHS = ['cctv1hd', 'cctv2hd', 'cctv3hd', 'cctv4hd', 'cctv5hd', 'cctv5p', 'cctv6hd', 'cctv7hd',
  'cctv8hd', 'cctv9hd', 'cctv10hd', 'cctv11hd', 'cctv12hd', 'cctv13hd', 'cctv14hd', 'cctv15hd', 'cctv16hd', 'cctv17hd'];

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
        timeout: timeout || 8000, headers: { 'User-Agent': 'Mozilla/5.0', 'Connection': 'close', 'Accept': '*/*' }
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
function ffprobe(file) {
  return new Promise((resolve) => {
    const p = spawn(FF, ['-hide_banner', '-i', file], { windowsHide: true });
    let err = '';
    p.stderr.on('data', d => err += d);
    p.on('exit', () => resolve(err));
  });
}

async function probe(url, withProbe) {
  const man = await get(url, 4, 8000);
  if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) return { err: 'man:' + (man.error || man.status) };
  const text = man.body.toString('utf8');
  let base = man.finalUrl, segs = parseSegs(text, base);
  if (text.includes('#EXT-X-STREAM-INF') && segs.length) {
    const lines = text.split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    if (!child) return { err: 'novariant' };
    const sub = await get(new URL(child, base).href, 4, 8000);
    if (sub.error || sub.status !== 200 || !sub.body) return { err: 'sub:' + (sub.error || sub.status) };
    base = sub.finalUrl; segs = parseSegs(sub.body.toString('utf8'), base);
  }
  if (!segs.length) return { err: 'noseg' };
  const take = segs.slice(-2);
  let bytes = 0, durSum = 0, msSum = 0, ok = 0, ts = false, lastBuf = null;
  for (const s of take) {
    const r = await get(s.u, 2, 15000);
    if (r.error || r.status !== 200 || !r.body || r.body.length < 2048) continue;
    bytes += r.body.length; durSum += s.dur; msSum += r.ms; ok++; lastBuf = r.body;
    if (r.body[0] === 0x47) ts = true;
  }
  if (!ok) return { err: 'seg' };
  const out = { ratio: +(durSum * 1000 / Math.max(1, msSum)).toFixed(2), kbps: Math.round(bytes * 8 / Math.max(1, msSum)), ok: ok + '/' + take.length, ts };
  if (withProbe && lastBuf) {
    const tmp = path.join(os.tmpdir(), 'vp_' + Math.random().toString(36).slice(2) + '.ts');
    fs.writeFileSync(tmp, lastBuf);
    const info = await ffprobe(tmp);
    try { fs.unlinkSync(tmp); } catch (e) {}
    out.video = /Stream #\d+:\d+.*Video:/.test(info);
    out.audio = /Stream #\d+:\d+.*Audio:/.test(info);
    out.vcodec = ((info.match(/Video: ([a-z0-9]+)/i) || [])[1] || '?');
    out.res = (info.match(/,\s*(\d{2,4}x\d{2,4})/) || [])[1] || '?';
  }
  return out;
}

(async () => {
  const jobs = [];
  for (const [h, mk] of Object.entries(HOSTS)) for (const c of CHS) jobs.push({ h, c, url: mk(c) });
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < jobs.length) {
      const j = jobs[idx++];
      const r = await probe(j.url, true);
      results.push({ ...j, ...r });
      if (r.err) console.log('❌ ' + j.h + ' ' + j.c + '  ' + r.err);
      else console.log((r.video ? '✅' : '⚠️') + ' ' + j.h + ' ' + j.c + '  ratio=' + r.ratio + 'x ' + r.kbps + 'kbps ' + r.vcodec + ' ' + r.res + ' audio=' + r.audio);
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));

  console.log('\n\n===== 有视频的高级源（ratio 排序） =====');
  const good = results.filter(r => r.video && r.audio && r.ratio >= 1.5).sort((a, b) => b.ratio - a.ratio);
  good.forEach(r => console.log('  ' + r.ratio + 'x  ' + r.kbps + 'kbps  ' + r.vcodec + ' ' + r.res + '  ' + r.h + '  ' + r.c + '\n     ' + r.url));
  fs.writeFileSync('tools/_vps_verified.json', JSON.stringify(good, null, 2));

  console.log('\n===== 每频道最佳源 =====');
  const best = {};
  for (const r of good) if (!best[r.c] || r.ratio > best[r.c].ratio) best[r.c] = r;
  for (const c of CHS) {
    if (best[c]) console.log('  ' + c + ' -> ' + best[c].ratio + 'x ' + best[c].vcodec + ' ' + best[c].res + '  ' + best[c].url);
    else console.log('  ' + c + ' -> 无可用');
  }
})();
