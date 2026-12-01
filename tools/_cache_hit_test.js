// 模拟 hls.js 播放：多次刷 manifest → 等 prefetch → 验证缓存命中
const http = require('http');
function get(url, timeout = 20000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    http.get(url, { timeout }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ ms: Date.now() - t0, body: Buffer.concat(parts), status: res.statusCode }));
    }).on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
  });
}
function parseSegs(text, baseUrl) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t && !t.startsWith('#')) {
      let u = t;
      try { u = new URL(t, baseUrl).href; } catch (e) {}
      if (u.includes('.ts') || u.includes('.m4s')) out.push(t.startsWith('/') ? t : u);
    }
  }
  return out;
}
(async () => {
  const SRC = 'http://173.208.212.130:8181/1080p/cctv1.m3u8';
  const PX = (u) => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);

  // 刷 3 次 manifest，模拟 hls.js 的刷新行为
  for (let i = 1; i <= 3; i++) {
    console.log('[manifest #' + i + '] 拉取中...');
    const m = await get(PX(SRC), 20000);
    if (m.err || m.status !== 200) {
      console.log('  FAIL:', m.err || 'HTTP ' + m.status);
      continue;
    }
    const text = m.body.toString('utf8');
    const segs = parseSegs(text, SRC);
    console.log('  OK ' + m.ms + 'ms, ' + segs.length + ' segs: ' + segs.join(', '));
    console.log('  等 5s 让 prefetch 跑...');
    await new Promise((r) => setTimeout(r, 5000));
  }

  // 现在测最新的几个分片是不是 HIT
  console.log('\n[最终测试] 拉最新 3 个分片，看命中情况...');
  const mFinal = await get(PX(SRC), 20000);
  if (mFinal.status !== 200) { console.log('manifest 失败'); return; }
  const segs = parseSegs(mFinal.body.toString('utf8'), SRC);
  for (let i = 0; i < Math.min(3, segs.length); i++) {
    const url = 'http://127.0.0.1:8321' + segs[i];
    const r = await get(url, 20000);
    const hit = !r.err && r.ms < 100 && r.status === 200;
    console.log('  seg[' + i + ']: ' + (r.err ? 'ERR ' + r.err : r.ms + 'ms ' + (r.body ? r.body.length + 'B' : 'no body')) + (hit ? ' ✅ HIT' : ' ❌ MISS'));
  }
})();
