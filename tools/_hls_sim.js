// 模拟 hls.js 真实播放：多次刷 manifest，每次 prefetch 拉完后验证缓存命中
// 每个频道测 1 个源，3 次 manifest 刷新，最终 3 个分片看 HIT 率
const http = require('http');
const fs = require('fs');

function get(url, timeout = 15000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    http.get(url, { timeout }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ ms: Date.now() - t0, body: Buffer.concat(parts), status: res.statusCode }));
    }).on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
  });
}

async function testChannel(name, src) {
  const PX = (u) => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);
  try {
    // 刷 3 次 manifest，每次间隔 6s
    for (let i = 1; i <= 3; i++) {
      const m = await get(PX(src), 20000);
      if (m.err || m.status !== 200) {
        return { name, verdict: 'manifest-fail', detail: m.err || 'HTTP ' + m.status };
      }
      if (i < 3) await new Promise((r) => setTimeout(r, 6000));
    }

    // 等 15 秒让 prefetch 彻底追上来
    await new Promise((r) => setTimeout(r, 15000));

    // 再拉最新 manifest，测这 3 片是不是都在缓存里
    const mFinal = await get(PX(src), 20000);
    if (mFinal.err || mFinal.status !== 200) {
      return { name, verdict: 'manifest-fail2', detail: mFinal.err || 'HTTP ' + mFinal.status };
    }
    const text = mFinal.body.toString('utf8');
    const segs = [];
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (t && !t.startsWith('#') && (t.includes('.ts') || t.includes('.m4s'))) segs.push(t);
    }

    let hits = 0, misses = 0, fail = 0;
    const results = [];
    for (const segPath of segs.slice(0, 3)) {
      const url = 'http://127.0.0.1:8321' + segPath;
      const r = await get(url, 20000);
      if (r.err || r.status !== 200) { fail++; results.push('FAIL(' + (r.err || r.status) + ')'); }
      else if (r.ms < 100) { hits++; results.push('HIT(' + r.ms + 'ms)'); }
      else { misses++; results.push('MISS(' + r.ms + 'ms)'); }
    }

    const verdict = hits === 3 ? '✅ FULL-HIT'
                  : hits >= 2 ? '🟡 PARTIAL ' + hits + '/3'
                  : fail > 0 ? '❌ FAIL'
                  : '❌ ALL-MISS';

    return { name, verdict, hits, misses, fail, results, total: segs.length };
  } catch (e) {
    return { name, verdict: 'ERR', detail: e.message };
  }
}

(async () => {
  // 从 tv_ui.html 解析 CCTV 频道
  const html = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
  const cctv = [];
  for (let i = 0; i < html.length; i++) {
    const t = html[i].trim();
    const m = t.match(/^"(CCTV-\d+[\+]?)",?$/);
    if (m) {
      const raw = (html[i + 5] || '').trim();
      const v = raw.slice(1, raw.endsWith('",') ? -2 : -1);
      const urls = v.split('|').filter((u) => /^https?:\/\//.test(u));
      if (urls.length) cctv.push({ name: m[1], url: urls[0] });
    }
  }

  console.log('=== hls.js 真实播放模拟（3 次 manifest 刷新 + prefetch 缓存命中验证）===');
  console.log('频道'.padEnd(10) + '  最终分片数  命中/总数  详情');
  console.log('-'.repeat(90));

  let fullHit = 0, partial = 0, bad = 0;
  for (const c of cctv) {
    const r = await testChannel(c.name, c.url);
    const pad = ' '.repeat(Math.max(0, 10 - r.name.length));
    const resStr = (r.results || []).join(' ').padEnd(40);
    if (r.verdict.includes('全命中')) fullHit++;
    else if (r.verdict.includes('部分命中')) partial++;
    else bad++;
    console.log(r.name + pad + '  ' + (r.total || '-').toString().padStart(6) + '  ' + ((r.hits || 0) + '/' + 3).padStart(7) + '  ' + (r.verdict + ' ' + (r.results || []).join(' ')));
  }

  console.log('-'.repeat(90));
  console.log('共 ' + cctv.length + ' 台: ✅ 全命中=' + fullHit + '  🟡 部分命中=' + partial + '  ❌ 异常=' + bad);
})();
