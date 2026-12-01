// 从原始数据源筛指定频道候选源，跟随重定向，按 margin + 码率双指标排序
const fs = require('fs');
const http = require('http');
const https = require('https');

const SRC = 'E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json';
const KEY = process.argv[2] || 'CCTV-11';
const LIMIT = +(process.argv[3] || 40);
const MIN_KBPS = +(process.argv[4] || 600);   // 码率门槛，低于此视为低清/纯音频

function req(url, headers, timeout = 10000, redirects = 0) {
  return new Promise((resolve) => {
    const mod = /^https:/.test(url) ? https : http;
    const t0 = Date.now();
    let u;
    try { u = new URL(url); } catch (e) { return resolve({ err: 'badurl', ms: 0 }); }
    const r = mod.request({
      hostname: u.hostname, port: u.port, path: u.pathname + u.search,
      method: 'GET', headers: Object.assign({ 'User-Agent': 'Mozilla/5.0' }, headers || {}), timeout,
    }, (res) => {
      // 跟随重定向
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 4) {
        res.resume();
        const next = new URL(res.headers.location, url).href;
        return resolve(req(next, headers, timeout, redirects + 1));
      }
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ ms: Date.now() - t0, status: res.statusCode, headers: res.headers, body: Buffer.concat(parts), finalUrl: url }));
    });
    r.on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
    r.on('timeout', () => { r.destroy(); resolve({ err: 'timeout', ms: Date.now() - t0 }); });
    r.end();
  });
}

async function parFetch(url, N = 6) {
  const t0 = Date.now();
  const probe = await req(url, { range: 'bytes=0-0' }, 10000);
  if (probe.err) return { ms: Date.now() - t0, size: 0, err: probe.err };
  if (probe.status !== 206) {
    const r = await req(url, {}, 15000);
    return { ms: Date.now() - t0, size: r.body ? r.body.length : 0, mode: 'plain', err: r.err };
  }
  const cr = probe.headers['content-range'] || '';
  const total = parseInt((cr.split('/')[1] || '0'), 10);
  if (!total) return { ms: Date.now() - t0, size: 0, mode: 'norange' };
  const chunk = Math.ceil(total / N);
  const tasks = [];
  for (let i = 0; i < N; i++) {
    const a = i * chunk, b = Math.min(total - 1, (i + 1) * chunk - 1);
    if (a > b) break;
    tasks.push(req(url, { range: 'bytes=' + a + '-' + b }, 15000));
  }
  const rs = await Promise.all(tasks);
  const size = rs.reduce((s, r) => s + (r.body ? r.body.length : 0), 0);
  const err = rs.find((r) => r.err);
  return { ms: Date.now() - t0, size, total, mode: 'range', err: err ? err.err : null };
}

function findFirstSeg(text, baseUrl) {
  let dur = 6, seg = null;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) dur = parseFloat(t.split(':')[1].split(',')[0]) || 6;
    else if (t && !t.startsWith('#') && (t.includes('.ts') || t.includes('.m4s') || t.includes('.aac'))) {
      seg = new URL(t, baseUrl).href; return { seg, dur };
    }
  }
  return { seg: null, dur };
}

(async () => {
  const arr = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  const kw = KEY.toUpperCase().replace('-', '');
  const uniq = [];
  const seen = new Set();
  for (const it of arr) {
    const name = String(it.name || '').toUpperCase().replace(/[\s-]/g, '');
    if (!name.includes(kw)) continue;
    const after = name.slice(name.indexOf(kw) + kw.length);
    if (after && /^[0-9KP+]/.test(after)) continue;
    const url = it.stream_url || '';
    if (!/^https?:\/\//.test(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    uniq.push(url);
  }
  console.log(KEY + ' 候选 ' + uniq.length + ' 条（测前 ' + Math.min(LIMIT, uniq.length) + ' 条，码率门槛 ' + MIN_KBPS + 'kbps）\n');

  const results = [];
  for (const url of uniq.slice(0, LIMIT)) {
    const m = await req(url, {}, 10000);
    if (!m.body || m.status !== 200) { results.push({ url, ok: false, why: 'manifest ' + (m.err || m.status) }); continue; }
    let text = m.body.toString('utf8');
    let { seg, dur } = findFirstSeg(text, m.finalUrl || url);
    if (!seg && text.includes('#EXT-X-STREAM-INF')) {
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) {
          const child = new URL(lines[i + 1].trim(), m.finalUrl || url).href;
          const m2 = await req(child, {}, 10000);
          if (m2.body) {
            const r2 = findFirstSeg(m2.body.toString('utf8'), m2.finalUrl || child);
            seg = r2.seg; dur = r2.dur;
          }
          break;
        }
      }
    }
    if (!seg) { results.push({ url, ok: false, why: 'no seg' }); continue; }
    const r = await parFetch(seg, 6);
    if (r.err || !r.size) { results.push({ url, ok: false, why: r.err || 'empty' }); continue; }
    const kbps = Math.round(r.size * 8 / 1000 / dur);
    const margin = r.ms / (dur * 1000);
    const ok = kbps >= MIN_KBPS && margin < 0.6;
    results.push({ url, ok, segMs: r.ms, kb: Math.round(r.size / 1024), dur, kbps, margin, why: ok ? '' : (kbps < MIN_KBPS ? '低码率' + kbps + 'kbps' : '太慢' + (margin * 100).toFixed(0) + '%') });
  }

  results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    return (a.margin || 99) - (b.margin || 99);
  });

  console.log('-'.repeat(104));
  for (const r of results) {
    if (r.ok) {
      console.log('  ✅ ' + String(Math.round(r.margin * 100)).padStart(3) + '%  ' + String(r.segMs).padStart(6) + 'ms  ' + String(r.kb).padStart(6) + 'KB  ' + String(r.kbps).padStart(5) + 'kbps  ' + r.url);
    } else {
      console.log('  ❌ ' + String(r.why || '').padEnd(20) + '  ' + r.url.slice(0, 72));
    }
  }
  const good = results.filter((r) => r.ok).length;
  console.log('\n可用 ' + good + ' / ' + results.length);
})();
