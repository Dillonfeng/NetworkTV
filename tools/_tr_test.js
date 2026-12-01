// 测试本地转码路径 /tr：跟随 302，验证降码率后播放余量
const http = require('http');

function get(url, timeout = 30000, redirects = 0) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = http.get(url, { timeout }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 5) {
        res.resume();
        const next = res.headers.location.startsWith('http')
          ? res.headers.location
          : 'http://127.0.0.1:8321' + res.headers.location;
        return resolve(get(next, timeout, redirects + 1));
      }
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ ms: Date.now() - t0, body: Buffer.concat(parts), status: res.statusCode, finalUrl: url }));
    });
    req.on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
    req.on('timeout', () => { req.destroy(); resolve({ err: 'timeout', ms: Date.now() - t0 }); });
  });
}

function parseSegs(txt, baseUrl) {
  const out = []; let dur = 2;
  for (const line of txt.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) dur = parseFloat(t.split(':')[1].split(',')[0]) || 2;
    else if (t && !t.startsWith('#') && t.includes('.ts')) {
      out.push({ url: t.startsWith('http') ? t : (new URL(t, baseUrl).href), dur });
    }
  }
  return out;
}

(async () => {
  const src = process.argv[2] || 'http://74.91.26.218:82/live/cctv5hd.m3u8';
  const secs = +(process.argv[3] || 30);
  const TR = 'http://127.0.0.1:8321/tr?u=' + encodeURIComponent(src);

  console.log('转码源: ' + src);
  console.log('等 ffmpeg 产出 playlist（最多 60s）...');

  let plUrl = null, playlist = null;
  const t0 = Date.now();
  for (let i = 0; i < 60; i++) {
    const r = await get(TR, 15000);
    if (r.status === 200 && r.body && r.body.toString().includes('#EXTM3U')) {
      const txt = r.body.toString();
      const n = (txt.match(/\.ts/g) || []).length;
      if (n >= 2) { playlist = txt; plUrl = r.finalUrl; console.log('playlist 就绪: ' + ((Date.now() - t0) / 1000).toFixed(1) + 's  含 ' + n + ' 片'); break; }
    }
    await new Promise((r2) => setTimeout(r2, 1000));
  }
  if (!playlist) { console.log('❌ 60s 内无 playlist'); process.exit(1); }

  const base = plUrl.replace(/[^/]*$/, '');
  console.log('\n连续拉片:');
  let content = 0, played = 0, stall = 0, fail = 0, maxMs = 0, totalMs = 0, totalBytes = 0;
  const seen = new Set();
  const deadline = Date.now() + secs * 1000 + 40000;

  while (content < secs && Date.now() < deadline) {
    const pl = await get(TR, 15000);
    if (!pl.body || pl.status !== 200) break;
    const segs = parseSegs(pl.body.toString(), base);
    for (const sg of segs) {
      if (content >= secs) break;
      if (seen.has(sg.url)) continue;
      seen.add(sg.url);
      const r = await get(sg.url, 20000);
      if (r.err || r.status !== 200 || !r.body || !r.body.length) { fail++; continue; }
      played++; content += sg.dur; totalMs += r.ms; totalBytes += r.body.length;
      if (r.ms > maxMs) maxMs = r.ms;
      const isStall = r.ms > sg.dur * 1000;
      if (isStall) stall++;
      console.log('  seg#' + played + ' ' + sg.dur + 's  ' + r.ms + 'ms  ' + Math.round(r.body.length / 1024) + 'KB  ' + (isStall ? '⚠️卡' : 'ok'));
    }
    await new Promise((r2) => setTimeout(r2, 600));
  }

  const kbps = Math.round(totalBytes * 8 / 1000 / Math.max(1, content));
  console.log('\n==== 结果 ====');
  console.log('播放 ' + played + ' 片 / ' + content.toFixed(0) + 's，用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's，码率 ' + kbps + 'kbps');
  console.log('卡顿 ' + stall + '  失败 ' + fail + '  最慢 ' + maxMs + 'ms  平均 ' + (played ? Math.round(totalMs / played) : 0) + 'ms');
  console.log((stall === 0 && fail === 0 && content >= secs * 0.9) ? '✅ 转码后连续播放无卡顿' : '❌ 未通过');
})();
