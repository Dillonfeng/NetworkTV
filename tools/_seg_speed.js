// 验证各频道源的单片下载速度（Range 4 路并发）
// 核心判定：单片耗时 < 片长 → 能流畅播放
const http = require('http');
const fs = require('fs');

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

function channelUrl(name) {
  const lines = fs.readFileSync('tv_ui.html', 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t === '"' + name + '",') {
      const raw = (lines[i + 5] || '').trim();
      const v = raw.slice(1, raw.endsWith('",') ? -2 : -1);
      return v.split('|').filter((u) => /^https?:\/\//.test(u));
    }
  }
  return [];
}

async function testSrc(name, src) {
  const PX = (u) => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);
  try {
    // 拉 manifest
    const m = await get(PX(src), 15000);
    if (m.err || m.status !== 200) return { name, verdict: 'FAIL-manifest', detail: m.err || 'HTTP ' + m.status };
    const text = m.body.toString('utf8');

    // 找前 3 片
    const segs = []; let dur = 6;
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (t.startsWith('#EXTINF:')) dur = parseFloat(t.split(':')[1].split(',')[0]) || 6;
      else if (t && !t.startsWith('#') && (t.includes('.ts') || t.includes('.m4s'))) {
        segs.push({ u: t, dur });
        if (segs.length >= 3) break;
      }
    }
    if (!segs.length) return { name, verdict: 'FAIL-segs', detail: 'no segs' };

    // 串行拉 3 片（模拟真实播放节奏：下一片之前上一片必须拉完）
    const times = [];
    let stall = 0, fail = 0;
    for (const seg of segs) {
      const r = await get('http://127.0.0.1:8321' + seg.u, 20000);
      if (r.err || r.status !== 200) { fail++; times.push(-1); continue; }
      times.push(r.ms);
      if (r.ms > seg.dur * 1000) stall++;
    }

    const maxMs = Math.max(...times.filter((x) => x > 0));
    const avgMs = Math.round(times.filter((x) => x > 0).reduce((a, b) => a + b, 0) / times.filter((x) => x > 0).length);
    const segDur = segs[0].dur;
    const speedOk = stall === 0 && fail === 0;
    const verdict = speedOk ? '✅ OK'
                  : fail > 0 ? '❌ FAIL(' + fail + ')'
                  : '⚠️ 卡顿' + stall + '/' + segs.length;

    return { name, verdict, maxMs, avgMs, segDur, times, stall, fail };
  } catch (e) {
    return { name, verdict: 'ERR', detail: e.message };
  }
}

(async () => {
  const names = ['CCTV-1', 'CCTV-2', 'CCTV-3', 'CCTV-4', 'CCTV-5', 'CCTV-5+', 'CCTV-6', 'CCTV-7', 'CCTV-8', 'CCTV-9', 'CCTV-10', 'CCTV-11', 'CCTV-12', 'CCTV-13', 'CCTV-14', 'CCTV-15', 'CCTV-16', 'CCTV-17'];

  console.log('=== 单片下载速度验证（片长 10s，耗时必须 < 10000ms 才不卡）===');
  console.log('频道        片长  最快  最慢   平均   状态');
  console.log('-'.repeat(80));

  for (const name of names) {
    const urls = channelUrl(name);
    if (!urls.length) continue;
    const r = await testSrc(name, urls[0]);
    const pad = ' '.repeat(Math.max(0, 10 - name.length));
    if (r.verdict.includes('OK') || r.verdict.includes('卡顿') || r.verdict.includes('FAIL') || r.verdict === 'ERR') {
      console.log(name + pad + '  ' + ((r.segDur || 0) + 's').padStart(4) + '  ' + (r.avgMs ? r.avgMs + 'ms' : '-').padStart(6) + '  ' + (r.maxMs + 'ms').padStart(6) + '  ' + (r.avgMs ? (r.maxMs / 1000).toFixed(1) + 'x' : '-').padStart(5) + '  ' + r.verdict);
    } else {
      console.log(name + pad + '  -   -     -      ' + r.verdict + ' ' + (r.detail || ''));
    }
  }
})();
