// 用正确方法（follow 302 + 真实分片 + 吞吐余量）扫描 CCTV 候选源
// 用法: node tools/_cctv_rescan.js cctv3
const fs = require('fs');
const http = require('http'), https = require('https');
const { URL } = require('url');

const DATA = 'E:/Home PC/ESP32-S3/step1_sources/github_m3u8_all.json';
const KEY = (process.argv[2] || 'cctv3').toLowerCase();
const CONCURRENCY = 8;

function get(url, maxRedir, timeout) {
  return new Promise((resolve) => {
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    if (!/^https?:$/.test(x.protocol)) return resolve({ error: 'badproto' });
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    let r;
    try {
      r = lib.request({
        method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
        timeout: timeout || 8000,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept': '*/*' }
      }, (msg) => {
        if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && maxRedir > 0) {
          msg.resume();
          get(new URL(msg.headers.location, x).href, maxRedir - 1, timeout).then(resolve);
          return;
        }
        const c = [];
        let firstAt = null;
        msg.on('data', (d) => { if (!firstAt) firstAt = Date.now(); c.push(d); });
        msg.on('end', () => resolve({
          status: msg.statusCode, body: Buffer.concat(c), finalUrl: url,
          ttfb: firstAt ? firstAt - t0 : -1, ms: Date.now() - t0
        }));
        msg.on('error', () => resolve({ error: 'stremerr' }));
      });
    } catch (e) { return resolve({ error: e.message }); }
    r.on('error', (e) => resolve({ error: e.message }));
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
    out.push({ u, dur });
    dur = 0;
  }
  return out;
}

async function probe(entry) {
  const url = entry.stream_url;
  const man = await get(url, 4, 7000);
  if (man.error || man.status !== 200 || !man.body) return { ...entry, verdict: 'fail:' + (man.error || man.status) };
  const text = man.body.toString('utf8');
  if (!text.includes('#EXTM3U')) return { ...entry, verdict: 'fail:notm3u8' };

  let base = man.finalUrl;
  let segs = parseSegs(text, base);

  // master playlist -> 选码率最高但合理的 variant
  if (text.includes('#EXT-X-STREAM-INF') && segs.length) {
    const variants = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('#EXT-X-STREAM-INF')) {
        const bwM = /BANDWIDTH=(\d+)/.exec(lines[i]);
        const child = lines[i + 1] && lines[i + 1].trim();
        if (child && !child.startsWith('#')) variants.push({ u: new URL(child, base).href, bw: bwM ? +bwM[1] : 0 });
      }
    }
    variants.sort((a, b) => a.bw - b.bw);
    if (!variants.length) return { ...entry, verdict: 'fail:novariant' };
    const pick = variants[Math.min(variants.length - 1, Math.floor(variants.length * 0.6))];
    const sub = await get(pick.u, 4, 7000);
    if (sub.error || sub.status !== 200 || !sub.body) return { ...entry, verdict: 'fail:sub' + (sub.error || sub.status) };
    base = sub.finalUrl;
    segs = parseSegs(sub.body.toString('utf8'), base);
  }

  if (!segs.length) return { ...entry, verdict: 'fail:noseg' };

  // 拉最后 2 个分片（最新的更可能活着）
  const take = segs.slice(-2);
  let bytes = 0, durSum = 0, msSum = 0, okCount = 0, isTs = false;
  for (const s of take) {
    const r = await get(s.u, 2, 15000);
    if (r.error || r.status !== 200 || !r.body || r.body.length < 2048) continue;
    bytes += r.body.length; durSum += (s.dur || 0); msSum += r.ms; okCount++;
    if (r.body[0] === 0x47) isTs = true;
  }
  if (!okCount) return { ...entry, verdict: 'fail:seg' };
  const kbps = msSum > 0 ? Math.round(bytes * 8 / msSum) : 0;
  // 实时倍数：内容时长 / 下载耗时
  const ratio = (durSum > 0 && msSum > 0) ? +(durSum * 1000 / msSum).toFixed(2) : null;
  return {
    ...entry, verdict: 'pass', segOk: okCount + '/' + take.length,
    kbps, ratio, segDur: durSum ? +(durSum / okCount).toFixed(1) : null, ts: isTs,
    host: (() => { try { return new URL(url).hostname; } catch (e) { return '?'; } })()
  };
}

(async () => {
  const all = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const re = new RegExp(KEY.replace(/[^a-z0-9]/g, '') + '|' + KEY, 'i');
  const cands = all.filter(e => {
    const s = ((e.name || '') + ' ' + (e.stream_url || '')).toLowerCase();
    return s.includes(KEY) && /^https?:\/\//.test(e.stream_url || '');
  });
  console.log('关键词=' + KEY + '  候选=' + cands.length);
  const results = [];
  let idx = 0;
  async function worker() {
    while (idx < cands.length) {
      const my = idx++;
      const r = await probe(cands[my]);
      results.push(r);
      if (r.verdict === 'pass') {
        console.log(`[${my}] ✅ ratio=${r.ratio}x ${r.kbps}kbps seg=${r.segOk} dur=${r.segDur}s | ${r.name}`);
      } else {
        console.log(`[${my}] ❌ ${r.verdict} | ${r.name}`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const pass = results.filter(r => r.verdict === 'pass');
  pass.sort((a, b) => (b.ratio || 0) - (a.ratio || 0));
  console.log('\n===== PASS ' + pass.length + ' / ' + results.length + ' (按实时倍数排序) =====');
  pass.forEach(r => console.log(`  ${r.ratio}x  ${r.kbps}kbps  ${r.segDur}s/片  ${r.segOk}  ${r.ts ? 'TS' : 'FMP4'}  ${r.name}\n     ${r.stream_url}`));
  fs.writeFileSync('tools/_rescan_' + KEY.replace(/[^a-z0-9]/g, '') + '.json', JSON.stringify(pass, null, 2));
})();
