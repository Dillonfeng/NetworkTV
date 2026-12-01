// 预取命中率验证：先拉 manifest 触发代理预取 → 等 8s → 测分片缓存命中
// 核心逻辑：预取命中 (<50ms) = 真实播放时 hls.js 从内存拿分片 = 不会卡
const http = require('http');
const https = require('https');
const fs = require('fs');

function get(url, timeout = 20000) {
  return new Promise((resolve) => {
    const mod = /^https:/.test(url) ? https : http;
    const t0 = Date.now();
    const req = mod.get(url, { timeout }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ ms: Date.now() - t0, body: Buffer.concat(parts), status: res.statusCode }));
    });
    req.on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
    req.on('timeout', () => { req.destroy(); resolve({ err: 'timeout', ms: Date.now() - t0 }); });
  });
}

async function prefetchHitTest(channelName, srcUrl) {
  const PX = (u) => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);

  // Step1: 拉 manifest，触发代理 prefetchSegments
  const m1 = await get(PX(srcUrl), 15000);
  if (m1.err || m1.status !== 200) return { ch: channelName, err: 'manifest1: ' + (m1.err || m1.status) };

  // Step2: 等 8s 让代理把预取分片塞进 SEG_CACHE
  await new Promise((r) => setTimeout(r, 8000));

  // Step3: 再刷一次 manifest，拿最新分片列表
  const m2 = await get(PX(srcUrl), 15000);
  if (m2.err || m2.status !== 200) return { ch: channelName, err: 'manifest2: ' + (m2.err || m2.status) };

  let text = m2.body.toString('utf8');
  // master -> 选第一个变体
  if (text.includes('#EXT-X-STREAM-INF')) {
    const lines = text.split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    }
    if (child) {
      const childUrl = child.startsWith('http') ? child : new URL(child, srcUrl).href;
      const sub = await get(PX(childUrl), 15000);
      if (sub.status === 200) text = sub.body.toString('utf8');
    }
  }

  // 解析分片
  const segs = []; let dur = 0;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) dur = parseFloat(t.split(':')[1].split(',')[0]) || 0;
    else if (t && !t.startsWith('#')) {
      let u = t;
      try { u = new URL(t, srcUrl).href; } catch (e) {}
      segs.push({ u, dur }); dur = 0;
    }
  }
  if (!segs.length) return { ch: channelName, err: 'no segs' };

  // Step4: 测前 3 片的缓存命中
  const hits = [];
  for (let i = 0; i < Math.min(3, segs.length); i++) {
    let segUrl = segs[i].u;
    if (!segUrl.startsWith('http')) segUrl = 'http://127.0.0.1:8321' + segUrl;
    const r = await get(segUrl, 15000);
    if (r.err) { hits.push({ i, ms: -1, hit: false, err: r.err }); continue; }
    const hit = r.ms < 50;  // <50ms = 内存缓存命中
    hits.push({ i, ms: r.ms, hit, size: r.body.length });
  }

  const coldTimes = hits.map((h) => h.ms >= 0 ? h.ms : Infinity);
  const hitCount = hits.filter((h) => h.hit).length;
  const validCold = coldTimes.filter((x) => isFinite(x));

  let verdict;
  if (hits.every((h) => h.err)) verdict = 'fail';
  else if (hitCount === hits.length) verdict = 'full-hit';
  else if (hitCount === 0) verdict = 'all-cold';
  else verdict = 'partial';

  return {
    ch: channelName,
    segCount: segs.length,
    hitCount,
    total: hits.length,
    max: validCold.length ? Math.max(...validCold) : -1,
    avg: validCold.length ? Math.round(validCold.reduce((a, b) => a + b, 0) / validCold.length) : -1,
    segs: hits.map((h) => h.ms < 0 ? 'err' : h.ms + 'ms' + (h.hit ? '✓' : '')).join(' '),
    verdict,
  };
}

// 从 tv_ui.html 解析央视频道
const htmlLines = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
const cctv = [];
for (let i = 0; i < htmlLines.length; i++) {
  const t = htmlLines[i].trim();
  const m = t.match(/^"((?:CCTV|CGTN|CGTV)[^"]*)",?$/);
  if (m) {
    const raw = (htmlLines[i + 5] || '').trim();
    const v = raw.slice(1, raw.endsWith('",') ? -2 : -1);
    const urls = v.split('|').filter((u) => /^https?:\/\//.test(u));
    if (urls.length) cctv.push({ name: m[1], url: urls[0] });
  }
}

(async () => {
  console.log('=== Prefetch Hit Rate Test (serial, ~10s per channel) ===');
  console.log('Channel     Segs  Hit/Total  ColdMax  ColdAvg  Segments                  Verdict');
  console.log('-'.repeat(105));
  const results = [];
  for (const c of cctv) {
    const r = await prefetchHitTest(c.name, c.url);
    results.push(r);
    if (r.err) {
      console.log(r.ch.padEnd(12) + '  -       -          -        -        -          ❌ ' + r.err);
    } else {
      const verStr = r.verdict === 'full-hit' ? '✅ FULL-HIT'
                   : r.verdict === 'all-cold' ? '❌ ALL-COLD'
                   : r.verdict === 'fail' ? '❌ FAIL'
                   : '🟡 PARTIAL ' + r.hitCount + '/' + r.total;
      console.log(
        r.ch.padEnd(12) + ' ' +
        String(r.segCount).padStart(4) + '  ' +
        (r.hitCount + '/' + r.total).padStart(9) + '  ' +
        String(r.max).padStart(6) + 'ms ' +
        String(r.avg).padStart(6) + 'ms ' +
        r.segs.padEnd(25) + ' ' +
        verStr
      );
    }
  }
  console.log('-'.repeat(105));
  const fullHit = results.filter((r) => r.verdict === 'full-hit').length;
  const partial = results.filter((r) => r.verdict === 'partial').length;
  const bad = results.filter((r) => r.verdict === 'all-cold' || r.verdict === 'fail').length;
  console.log('Total ' + results.length + ' channels: ✅ full-hit=' + fullHit + '  🟡 partial=' + partial + '  ❌ bad=' + bad);
})();
