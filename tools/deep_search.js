// 单频道深度搜索：枚举所有候选 + 并发实测，输出排名
// 用法: node tools/deep_search.js CCTV-1
const fs = require('fs');
const http = require('http'), https = require('https');
const { URL } = require('url');

const POOL = 'E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json';
const CH = process.argv[2] || 'CCTV-1';
const NUM = CH.replace('CCTV-', '').replace('+', 'plus');
const IS_PLUS = NUM === 'plus';
const N = parseInt(NUM, 10);
const CONC = 4;
const PAR = 4;

function get(url, headers, timeout, redirects) {
  return new Promise((resolve) => {
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    if (!/^https?:$/.test(x.protocol)) return resolve({ error: 'proto' });
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    let r;
    try {
      r = lib.request({
        method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
        timeout: timeout || 12000, headers: Object.assign({ 'User-Agent': 'Mozilla/5.0', 'Accept': '*/*' }, headers || {})
      }, (msg) => {
        if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && (redirects === undefined ? 5 : redirects) > 0) {
          msg.resume();
          get(new URL(msg.headers.location, x).href, headers, timeout, (redirects === undefined ? 5 : redirects) - 1).then(resolve);
          return;
        }
        const c = []; let n = 0;
        msg.on('data', d => { n += d.length; c.push(d); });
        msg.on('end', () => resolve({ status: msg.statusCode, h: msg.headers, body: Buffer.concat(c), size: n, ms: Date.now() - t0, finalUrl: url }));
        msg.on('error', () => resolve({ error: 'stremerr', ms: Date.now() - t0 }));
      });
    } catch (e) { return resolve({ error: e.message }); }
    r.on('error', e => resolve({ error: e.message, ms: Date.now() - t0 }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout', ms: Date.now() - t0 }); });
    r.end();
  });
}
function parseSegs(text, base) {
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
async function expand(url) {
  const man = await get(url, {}, 12000);
  if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) return null;
  const text = man.body.toString('utf8');
  let base = man.finalUrl || url, segs = parseSegs(text, base);
  if (text.includes('#EXT-X-STREAM-INF') && segs.length) {
    const lines = text.split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    if (!child) return null;
    let cu; try { cu = new URL(child, base).href; } catch (e) { cu = child; }
    const sub = await get(cu, {}, 12000);
    if (sub.error || sub.status !== 200 || !sub.body) return null;
    base = sub.finalUrl || cu; segs = parseSegs(sub.body.toString('utf8'), base);
  }
  return segs.length ? { segs, base } : null;
}
// 并发下载分片（模拟代理行为）
async function fetchSegParallel(u) {
  const probe = await get(u, { range: 'bytes=0-921599' }, 20000);
  if (probe.error) return null;
  if (probe.status === 200) return { buf: probe.body, ms: probe.ms };
  if (probe.status !== 206) return null;
  const total = parseInt(((probe.h['content-range'] || '').split('/')[1] || '0'), 10);
  if (!total || probe.body.length >= total) return { buf: probe.body, ms: probe.ms };
  const start = probe.body.length, rest = total - start;
  const n = Math.min(PAR, Math.max(2, Math.ceil(rest / (256 * 1024))));
  const chunk = Math.ceil(rest / n);
  const t0 = Date.now();
  const jobs = [];
  for (let i = 0; i < n; i++) {
    const a = start + i * chunk, b = Math.min(total - 1, start + (i + 1) * chunk - 1);
    if (a > b) break;
    jobs.push((async () => {
      const r = await get(u, { range: 'bytes=' + a + '-' + b }, 25000);
      if (r.error) throw new Error(r.error);
      if (r.status === 206) return r.body;
      if (r.status === 200) return r.body.slice(a, b + 1);
      throw new Error('HTTP ' + r.status);
    })());
  }
  try {
    const parts = await Promise.all(jobs);
    return { buf: Buffer.concat([probe.body, ...parts]), ms: Date.now() - t0 };
  } catch (e) { return null; }
}

async function evaluate(url) {
  const ex = await expand(url);
  if (!ex) return { url, ok: false, why: 'manifest' };
  const take = ex.segs.slice(-3);
  let content = 0, ms = 0, bytes = 0, fails = 0, maxSeg = 0;
  for (const s of take) {
    const r = await fetchSegParallel(s.u);
    if (!r || !r.buf || r.buf.length < 2048) { fails++; continue; }
    content += s.dur; ms += r.ms; bytes += r.buf.length;
    if (r.ms > maxSeg) maxSeg = r.ms;
  }
  if (!content || !ms) return { url, ok: false, why: 'seg' };
  const margin = +(content * 1000 / ms).toFixed(2);
  const kbps = Math.round(bytes * 8 / ms);
  const avgDur = content / (take.length - fails);
  const segLimit = Math.max(5000, Math.round(avgDur * 1000 * 0.85));
  const ok = fails === 0 && margin >= 1.3 && maxSeg <= segLimit;
  return { url, ok, margin, kbps, maxSeg, fails, avgDur: +avgDur.toFixed(1), why: ok ? 'OK' : (fails ? '失败' : margin < 1.3 ? '余量' : '单片') };
}

(async () => {
  const all = JSON.parse(fs.readFileSync(POOL, 'utf8'));
  const seen = new Set(); const cands = [];
  for (const e of all) {
    const u = e.stream_url || '';
    if (!/^https?:\/\//.test(u)) continue;
    if (u.indexOf('piccpndali') >= 0) continue;
    const nm = (e.name || '').toUpperCase().replace(/\s/g, '');
    let hit;
    if (IS_PLUS) hit = /CCTV5\+|CCTV5PLUS/.test(nm);
    else hit = new RegExp('CCTV[-_]?' + N + '(?![0-9KP\u4e00-\u9fa5])').test(nm);
    if (!hit) continue;
    let host; try { host = new URL(u).hostname; } catch (x) { continue; }
    if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host)) continue;
    if (seen.has(u)) continue;
    seen.add(u); cands.push(u);
  }
  console.log(CH + ' 候选 ' + cands.length + ' 个，开始并发实测...\n');
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < cands.length) {
      const my = cands[idx++];
      const r = await evaluate(my);
      results.push(r);
      if (r.ok) console.log('✅ ' + r.margin + 'x  ' + r.kbps + 'kbps  maxSeg=' + r.maxSeg + 'ms  ' + r.url);
      else console.log('   ❌ ' + r.why + '  ' + r.url.slice(0, 90));
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));

  const good = results.filter(r => r.ok).sort((a, b) => b.margin - a.margin);
  console.log('\n========== ' + CH + ' 达标 ' + good.length + ' / ' + results.length + ' ==========');
  good.slice(0, 6).forEach((r, i) => console.log('#' + (i + 1) + '  ' + r.margin + 'x  ' + r.kbps + 'kbps\n     ' + r.url));

  // 写入 tv_ui.html
  if (good.length) {
    const top = good.slice(0, 3).map(r => r.url);
    const lines = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (t !== '"' + CH + '",') continue;
      const idx2 = i + 5;
      const isLast = lines[idx2].trim().endsWith('",');
      lines[idx2] = '  "' + top.join('|') + '"' + (isLast ? ',' : '');
      fs.writeFileSync('tv_ui.html', lines.join('\r\n'), 'utf8');
      console.log('\n💾 已写入 ' + CH + '  ' + top.length + ' 源');
      break;
    }
  }
})();
