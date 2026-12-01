// 最终验证：完全按真实播放路径
// - 命中转码白名单的源 → 走 /tr（ffmpeg 降码率）
// - 其余 → 走 /proxy（Range 并发）
const fs = require('fs');
const http = require('http');

// UI 默认走 /proxy（启动快），仅卡顿时才自动切转码；验证按默认路径跑
const LOWBR = /__never_match__/;

function get(url, timeout = 25000, redirects = 0) {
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
  const out = []; let dur = 6;
  for (const line of txt.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) dur = parseFloat(t.split(':')[1].split(',')[0]) || 6;
    else if (t && !t.startsWith('#') && (t.includes('.ts') || t.includes('.m4s'))) {
      out.push({ url: t.startsWith('http') ? t : (t.startsWith('/') ? 'http://127.0.0.1:8321' + t : new URL(t, baseUrl).href), dur });
    }
  }
  return out;
}

function channelUrls(name) {
  const lines = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '"' + name + '",') {
      const raw = (lines[i + 5] || '').trim();
      const v = raw.slice(1, raw.endsWith('",') ? -2 : -1);
      return v.split('|').filter((u) => /^https?:\/\//.test(u));
    }
  }
  return [];
}

async function playTest(src, secs) {
  const isTr = LOWBR.test(src);
  const entry = isTr
    ? 'http://127.0.0.1:8321/tr?u=' + encodeURIComponent(src)
    : 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(src);

  const t0 = Date.now();
  // 首次拿 playlist（转码需要等 ffmpeg）
  let playlist = null, plUrl = entry;
  const waitMax = isTr ? 60 : 15;
  for (let i = 0; i < waitMax; i++) {
    const r = await get(entry, 20000);
    if (r.status === 200 && r.body && r.body.toString().includes('#EXTM3U')) {
      const txt = r.body.toString();
      const n = (txt.match(/\.(ts|m4s)/g) || []).length;
      if (n >= 1) { playlist = txt; plUrl = r.finalUrl || entry; break; }
    }
    if (!isTr && i >= 3) break;
    await new Promise((r2) => setTimeout(r2, 1000));
  }
  if (!playlist) return { mode: isTr ? 'tr' : 'px', ok: false, why: 'no playlist' };

  const startup = Date.now() - t0;
  const base = plUrl.replace(/[^/]*$/, '');
  const seen = new Set();
  let content = 0, played = 0, stall = 0, fail = 0, maxMs = 0, totalMs = 0, bytes = 0;
  const deadline = Date.now() + secs * 1000 + 45000;

  while (content < secs && Date.now() < deadline) {
    // 每 3 秒刷一次 playlist
    const pl = await get(entry, 20000);
    if (!pl.body || pl.status !== 200) { await new Promise((r2) => setTimeout(r2, 800)); continue; }
    const segs = parseSegs(pl.body.toString(), base);
    let got = 0;
    for (const sg of segs) {
      if (content >= secs) break;
      if (seen.has(sg.url)) continue;
      seen.add(sg.url);
      const r = await get(sg.url, 25000);
      if (r.err || r.status !== 200 || !r.body || !r.body.length) { fail++; continue; }
      played++; content += sg.dur; totalMs += r.ms; bytes += r.body.length;
      if (r.ms > maxMs) maxMs = r.ms;
      if (r.ms > sg.dur * 1000) stall++;
      got++;
    }
    if (!got) await new Promise((r2) => setTimeout(r2, 700));
  }

  const kbps = Math.round(bytes * 8 / 1000 / Math.max(1, content));
  const ok = fail === 0 && stall === 0 && content >= secs * 0.85;
  return { mode: isTr ? 'tr' : 'px', ok, content, played, stall, fail, maxMs, avg: played ? Math.round(totalMs / played) : 0, kbps, startup };
}

(async () => {
  const secs = +(process.argv[2] || 40);
  const names = ['CCTV-1', 'CCTV-2', 'CCTV-3', 'CCTV-4', 'CCTV-5', 'CCTV-5+', 'CCTV-6', 'CCTV-7', 'CCTV-8', 'CCTV-9', 'CCTV-10', 'CCTV-11', 'CCTV-12', 'CCTV-13', 'CCTV-14', 'CCTV-15', 'CCTV-16', 'CCTV-17'];

  console.log('=== 真实播放路径验证（转码源走 /tr，其余走 /proxy）每台 ' + secs + 's ===');
  console.log('频道        路径  内容   启动    卡顿 失败  最慢     平均    码率      结论');
  console.log('-'.repeat(96));

  let pass = 0;
  const bad = [];
  for (const name of names) {
    const urls = channelUrls(name);
    if (!urls.length) { console.log(name.padEnd(10) + '  -    -      无源'); continue; }
    let res = null;
    // 多源：逐个试，只要有一个通过就用它
    for (let i = 0; i < urls.length; i++) {
      const r = await playTest(urls[i], secs);
      if (r.ok) { res = r; res.srcIdx = i + 1; break; }
      if (!res) { res = r; res.srcIdx = i + 1; }
    }
    if (!res) { console.log(name.padEnd(10) + '  -    全失败'); bad.push(name); continue; }
    const pad = ' '.repeat(Math.max(0, 10 - name.length));
    console.log(
      name + pad + '  ' + res.mode + '   ' + (res.content ? res.content.toFixed(0) + 's' : '-').padStart(5) +
      '  ' + (res.startup ? (res.startup / 1000).toFixed(1) + 's' : '-').padStart(6) +
      '  ' + String(res.stall || 0).padStart(3) + '  ' + String(res.fail || 0).padStart(3) +
      '  ' + String(res.maxMs || 0).padStart(6) + 'ms ' + String(res.avg || 0).padStart(5) + 'ms ' +
      String(res.kbps || 0).padStart(5) + 'kbps  ' +
      (res.ok ? '✅' : '❌') + ' 源#' + res.srcIdx + (res.why ? ' ' + res.why : '')
    );
    if (res.ok) pass++; else bad.push(name + '(源#' + res.srcIdx + ')');
  }
  console.log('-'.repeat(96));
  console.log('通过 ' + pass + '/' + names.length + (bad.length ? '   未通过: ' + bad.join(', ') : '   🎉 全通过'));
})();
