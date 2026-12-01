// 真实播放路径验证：完全经本地代理 8321，模拟 hls.js 直播串行取片节奏
// 用法: node tools/_play_sim.js CCTV-1 [秒数]
// 判定: 单片下载耗时 > 该片时长 => 该片会造成卡顿
const http = require('http');
const fs = require('fs');
const { URL } = require('url');

const PX = (u) => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);

function get(url, timeout = 30000) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const req = http.request({
      method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
      timeout, headers: { 'User-Agent': 'Mozilla/5.0' },
    }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(parts), ms: Date.now() - t0 }));
      res.on('error', (e) => resolve({ error: e.message, ms: Date.now() - t0 }));
    });
    req.on('error', (e) => resolve({ error: e.message, ms: Date.now() - t0 }));
    req.on('timeout', () => { req.destroy(); resolve({ error: 'timeout', ms: Date.now() - t0 }); });
    req.end();
  });
}

// 代理返回的播放列表里分片地址已被重写为 /proxy?u=<enc>，这里还原成原始上游 URL，
// 之后统一再用 PX() 请求一次，避免双重代理。
function unwrap(u) {
  try {
    const x = new URL(u);
    if (x.pathname === '/proxy') {
      const inner = x.searchParams.get('u');
      if (inner && /^https?:\/\//.test(inner)) return inner;
    }
  } catch (e) {}
  return u;
}

function parseSegs(text, baseUrl) {
  const out = []; let dur = 0;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, baseUrl).href; } catch (e) { u = t; }
    out.push({ u: unwrap(u), dur });
    dur = 0;
  }
  return out;
}

function channelUrl(name) {
  const lines = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === '"' + name + '",') {
      const raw = lines[i + 5].trim();
      const v = raw.slice(1, raw.endsWith('",') ? -2 : -1);
      return v.split('|').filter((u) => /^https?:\/\//.test(u));
    }
  }
  return [];
}

(async () => {
  const name = (process.argv[2] || 'CCTV-1').toUpperCase();
  const srcArg = process.argv.find((a) => a.startsWith('--src='));
  const forceSrc = srcArg ? +srcArg.split('=')[1] - 1 : -1;
  const secArg = process.argv.slice(3).find((a) => !a.startsWith('--'));
  const secs = +(secArg || 60);
  const urls = channelUrl(name);
  if (!urls.length) { console.log('找不到频道 ' + name); return; }

  // 主源优先；若主源起不来再试备用
  for (let si = 0; si < urls.length; si++) {
    if (forceSrc >= 0 && si !== forceSrc) continue;
    const src = urls[si];
    console.log('\n===== ' + name + ' #' + (si + 1) + '/' + urls.length + ' =====');
    console.log(src);
    const t0 = Date.now();
    let man = await get(PX(src), 15000);
    if (man.error || man.status !== 200) { console.log('  manifest 失败: ' + (man.error || man.status)); continue; }
    let text = man.body.toString('utf8');
    let segs = parseSegs(text, src);
    // master -> 选第一个变体
    if (text.includes('#EXT-X-STREAM-INF')) {
      const lines = text.split(/\r?\n/);
      let child = null;
      for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
      if (!child) { console.log('  master 无变体'); continue; }
      const sub = await get(PX(unwrap(new URL(child, src).href)), 15000);
      if (sub.status !== 200) { console.log('  变体失败 ' + sub.status); continue; }
      text = sub.body.toString('utf8');
      segs = parseSegs(text, unwrap(new URL(child, src).href));
    }
    if (!segs.length) { console.log('  无分片'); continue; }

    console.log('  manifest ' + man.ms + 'ms，分片 ' + segs.length + ' 条，片长≈' + (segs[0].dur || '?') + 's');
    const seen = new Set();
    let content = 0, played = 0, stalls = 0, fails = 0, maxMs = 0, totalMs = 0;
    let lastMan = 0;
    let abort = false;
    const deadline = t0 + secs * 1000 + 40000;

    while (content < secs && Date.now() < deadline) {
      const now = Date.now();
      if (now - lastMan > 4000) {
        lastMan = now;
        const m2 = await get(PX(src), 12000);
        if (m2.status === 200) {
          let t2 = m2.body.toString('utf8');
          let bs = src;
          if (t2.includes('#EXT-X-STREAM-INF')) {
            const lines = t2.split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { bs = unwrap(new URL(lines[i + 1].trim(), src).href); break; }
            const s2 = await get(PX(bs), 12000);
            if (s2.status === 200) t2 = s2.body.toString('utf8');
          }
          const fresh = parseSegs(t2, bs).filter((s) => !seen.has(s.u));
          for (const f of fresh) {
            if (content >= secs) break;
            const r = await get(PX(f.u), 30000);
            if (r.error || r.status !== 200 || !r.body || !r.body.length) { fails++; seen.add(f.u); continue; }
            seen.add(f.u);
            played++; content += f.dur; totalMs += r.ms;
            if (r.ms > maxMs) maxMs = r.ms;
            const stall = r.ms > f.dur * 1000;
            if (stall) stalls++;
            console.log('   seg#' + played + ' ' + f.dur + 's  ' + r.ms + 'ms  ' + (stall ? '⚠️ 卡顿' : 'ok') + '  ' + Math.round(r.body.length / 1024) + 'KB');
            if (fails >= 5) { console.log('  失败过多，中止'); abort = true; break; }
          }
          if (abort) break;
        }
      } else {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    const elapsed = Date.now() - t0;
    console.log('\n  ==== 结果: 播放 ' + played + ' 片 / ' + content.toFixed(0) + 's 内容, 用时 ' + (elapsed / 1000).toFixed(1) + 's ====');
    console.log('  卡顿片数: ' + stalls + '  失败: ' + fails + '  最慢片: ' + maxMs + 'ms  平均: ' + (played ? Math.round(totalMs / played) : 0) + 'ms');
    console.log('  ' + (stalls === 0 && fails === 0 && content >= secs * 0.9 ? '✅ 连续播放无卡顿' : '❌ 未通过'));
    if (stalls === 0 && fails === 0 && content >= secs * 0.9) return;
  }
})();
