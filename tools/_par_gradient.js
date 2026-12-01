// 并发梯度实验 v2：经代理拿分片上游地址，直连测 N 路并发吞吐
const http = require('http');
const https = require('https');

function req(url, headers, timeout = 45000, redirects = 0) {
  return new Promise((resolve) => {
    const mod = /^https:/.test(url) ? https : http;
    const t0 = Date.now();
    let u;
    try { u = new URL(url); } catch (e) { return resolve({ err: 'badurl', ms: 0 }); }
    const r = mod.request({
      hostname: u.hostname, port: u.port, path: u.pathname + u.search,
      method: 'GET',
      headers: Object.assign({ 'User-Agent': 'Mozilla/5.0' }, headers || {}),
      timeout,
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 4) {
        res.resume();
        const next = new URL(res.headers.location, url).href;
        return resolve(req(next, headers, timeout, redirects + 1));
      }
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ ms: Date.now() - t0, status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
    });
    r.on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
    r.on('timeout', () => { r.destroy(); resolve({ err: 'timeout', ms: Date.now() - t0 }); });
    r.end();
  });
}

// 从代理拿 playlist，unwrap 出上游分片地址
async function pickSeg(src) {
  const px = 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(src);
  const m = await req(px, {}, 20000);
  if (!m.body || m.status !== 200) return { err: 'manifest ' + (m.err || m.status) };
  let text = m.body.toString('utf8');
  if (text.includes('#EXT-X-STREAM-INF')) {
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) {
        const child = lines[i + 1].trim();
        let inner = child;
        if (child.startsWith('/proxy')) {
          const q = child.split('u=')[1];
          if (q) inner = decodeURIComponent(q);
        }
        const m2 = await req('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(inner), {}, 20000);
        if (m2.body) text = m2.body.toString('utf8');
        break;
      }
    }
  }
  let dur = 6;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) dur = parseFloat(t.split(':')[1].split(',')[0]) || 6;
    else if (t && !t.startsWith('#') && (t.includes('.ts') || t.includes('.m4s'))) {
      let u = t;
      if (t.startsWith('/proxy')) {
        const q = t.split('u=')[1];
        if (q) u = decodeURIComponent(q);
      }
      return { url: u, dur };
    }
  }
  return { err: 'no seg' };
}

async function fetchN(url, N) {
  const t0 = Date.now();
  if (N <= 1) {
    const r = await req(url, {}, 60000);
    return { ms: Date.now() - t0, size: r.body ? r.body.length : 0, err: r.err };
  }
  const probe = await req(url, { range: 'bytes=0-0' }, 15000);
  if (probe.status !== 206) {
    const r = await req(url, {}, 60000);
    return { ms: Date.now() - t0, size: r.body ? r.body.length : 0, err: r.err || ('norange ' + probe.status) };
  }
  const cr = probe.headers['content-range'] || '';
  const total = parseInt((cr.split('/')[1] || '0'), 10);
  if (!total) return { ms: Date.now() - t0, size: 0, err: 'nototal' };
  const chunk = Math.ceil(total / N);
  const tasks = [];
  for (let i = 0; i < N; i++) {
    const a = i * chunk, b = Math.min(total - 1, (i + 1) * chunk - 1);
    if (a > b) break;
    tasks.push(req(url, { range: 'bytes=' + a + '-' + b }, 60000));
  }
  const rs = await Promise.all(tasks);
  const size = rs.reduce((s, r) => s + (r.body ? r.body.length : 0), 0);
  const err = rs.find((r) => r.err);
  return { ms: Date.now() - t0, size, total, err: err ? err.err : null };
}

(async () => {
  const chans = [
    { name: 'CCTV-1', src: 'http://204.12.221.218:8181/3m1080p/cctv1.m3u8' },
    { name: 'CCTV-5', src: 'http://74.91.26.218:82/live/cctv5hd.m3u8' },
    { name: 'CCTV-16', src: 'http://74.91.26.218:82/live/cctv16hd.m3u8' },
  ];
  const NS = [1, 2, 4, 6, 8, 12, 16];

  for (const c of chans) {
    console.log('\n' + '='.repeat(74));
    console.log(c.name + '  并发梯度（同一分片，N 路 Range）');
    console.log('='.repeat(74));
    const seg = await pickSeg(c.src);
    if (!seg.url) { console.log('  跳过: ' + seg.err); continue; }
    console.log('分片: ' + seg.url.slice(-52) + '  片长=' + seg.dur + 's');

    const rows = [];
    for (const N of NS) {
      const r = await fetchN(seg.url, N);
      if (r.err && r.size === 0) { console.log('  N=' + String(N).padStart(2) + '  ❌ ' + r.err); continue; }
      const mbps = +(r.size * 8 / 1000 / (r.ms / 1000)).toFixed(2);
      const margin = (r.ms / (seg.dur * 1000) * 100).toFixed(0);
      rows.push({ N, ms: r.ms, mbps });
      console.log('  N=' + String(N).padStart(2) + '  ' + String(r.ms).padStart(6) + 'ms  ' + (r.size / 1024 / 1024).toFixed(2) + 'MB  ' + String(mbps).padStart(6) + 'Mbps  margin=' + margin + '%' + (r.err ? '  (' + r.err + ')' : ''));
    }
    if (rows.length >= 2) {
      const base = rows[0];
      const best = rows.reduce((a, b) => (a.mbps > b.mbps ? a : b));
      console.log('  >> N=1 基准 ' + base.mbps + 'Mbps');
      console.log('  >> 最优 N=' + best.N + '  ' + best.mbps + 'Mbps  耗时提速 ' + (base.ms / best.ms).toFixed(2) + 'x  吞吐提升 ' + (best.mbps / base.mbps).toFixed(2) + 'x');
      const last = rows[rows.length - 1];
      console.log('  >> ' + (last.mbps < best.mbps * 0.95 ? '天花板在 N=' + best.N + '（N=' + last.N + ' 反而降）' : '到 N=' + last.N + ' 仍未见顶'));
    }
  }
})();
