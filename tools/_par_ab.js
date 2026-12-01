// 并发机制有效性验证：同一分片，4 种拉法对比耗时
// A: 直连单连接整包
// B: 直连 Range 4 路均分（先 bytes=0-0 探测总长，再 4 路并发）—— 理想并发
// C: 当前代理实现（bytes=0-900K 探测 + 剩余并发）
// D: 走本地代理 8321
const http = require('http');
const https = require('https');

function req(url, headers, timeout = 30000) {
  return new Promise((resolve) => {
    const mod = /^https:/.test(url) ? https : http;
    const t0 = Date.now();
    const u = new URL(url);
    const r = mod.request({
      hostname: u.hostname, port: u.port, path: u.pathname + u.search,
      method: 'GET', headers: Object.assign({ 'User-Agent': 'Mozilla/5.0' }, headers || {}),
      timeout,
    }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => resolve({ ms: Date.now() - t0, status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
    });
    r.on('error', (e) => resolve({ err: e.message, ms: Date.now() - t0 }));
    r.on('timeout', () => { r.destroy(); resolve({ err: 'timeout', ms: Date.now() - t0 }); });
    r.end();
  });
}

const PX = (u) => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);

async function getSegUrls(src) {
  const m = await req(PX(src), {}, 15000);
  if (!m.body) return [];
  const text = m.body.toString('utf8');
  const out = [];
  let dur = 6;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) dur = parseFloat(t.split(':')[1].split(',')[0]) || 6;
    else if (t && !t.startsWith('#') && (t.includes('.ts') || t.includes('.m4s'))) {
      out.push({ path: t, dur });
      if (out.length >= 3) break;
    }
  }
  return out;
}

// 从代理路径还原上游真实 URL
function unwrap(p) {
  if (p.startsWith('/proxy')) {
    const q = p.split('u=')[1];
    if (q) return decodeURIComponent(q);
  }
  return p.startsWith('http') ? p : null;
}

// A: 单连接整包
async function methodA(u) {
  const r = await req(u, {}, 40000);
  return { ms: r.ms, size: r.body ? r.body.length : 0, err: r.err, status: r.status };
}

// B: bytes=0-0 探测总长 + N 路并发均分
async function methodB(u, N = 4) {
  const t0 = Date.now();
  const probe = await req(u, { range: 'bytes=0-0' }, 20000);
  if (probe.status !== 206) {
    return { ms: Date.now() - t0, mode: 'no-range(200/err) status=' + probe.status, size: probe.body ? probe.body.length : 0 };
  }
  const cr = probe.headers['content-range'] || '';
  const total = parseInt((cr.split('/')[1] || '0'), 10);
  if (!total) return { ms: Date.now() - t0, mode: 'no-total' };
  const chunk = Math.ceil(total / N);
  const tasks = [];
  for (let i = 0; i < N; i++) {
    const a = i * chunk;
    const b = Math.min(total - 1, (i + 1) * chunk - 1);
    if (a > b) break;
    tasks.push(req(u, { range: 'bytes=' + a + '-' + b }, 40000));
  }
  const rs = await Promise.all(tasks);
  const ms = Date.now() - t0;
  const size = rs.reduce((s, r) => s + (r.body ? r.body.length : 0), 0);
  const errs = rs.filter((r) => r.err).map((r) => r.err);
  return { ms, size, total, err: errs.length ? errs.join(',') : null, n: tasks.length };
}

// C: 当前实现 bytes=0-900K 探测 + 剩余并发
const SEG_PAR_MIN = 900 * 1024;
async function methodC(u, N = 4) {
  const t0 = Date.now();
  const probe = await req(u, { range: 'bytes=0-' + (SEG_PAR_MIN - 1) }, 40000);
  if (probe.status !== 206) {
    const r = await req(u, {}, 40000);
    return { ms: Date.now() - t0, mode: 'fallback-plain status=' + probe.status, size: r.body ? r.body.length : 0 };
  }
  const first = probe.body ? probe.body.length : 0;
  const cr = probe.headers['content-range'] || '';
  const total = parseInt((cr.split('/')[1] || '0'), 10);
  if (!total || first >= total) return { ms: Date.now() - t0, mode: 'probe-only', size: first, total };
  const start = first;
  const rest = total - start;
  const n = Math.min(N, Math.max(2, Math.ceil(rest / (256 * 1024))));
  const chunk = Math.ceil(rest / n);
  const tasks = [];
  for (let i = 0; i < n; i++) {
    const a = start + i * chunk;
    const b = Math.min(total - 1, start + (i + 1) * chunk - 1);
    if (a > b) break;
    tasks.push(req(u, { range: 'bytes=' + a + '-' + b }, 40000));
  }
  const rs = await Promise.all(tasks);
  const ms = Date.now() - t0;
  const size = first + rs.reduce((s, r) => s + (r.body ? r.body.length : 0), 0);
  return { ms, size, total, n: tasks.length, probeMs: 0 };
}

// D: 走代理
async function methodD(p) {
  const r = await req('http://127.0.0.1:8321' + p, {}, 40000);
  return { ms: r.ms, size: r.body ? r.body.length : 0, err: r.err, status: r.status };
}

(async () => {
  const tests = [
    { name: 'CCTV-1', src: 'http://173.208.212.130:8181/1080p/cctv1.m3u8' },
    { name: 'CCTV-5', src: 'http://74.91.26.218:82/live/cctv5hd.m3u8' },
  ];

  for (const t of tests) {
    console.log('\n' + '='.repeat(78));
    console.log('频道: ' + t.name + '   源: ' + t.src);
    console.log('='.repeat(78));
    const segs = await getSegUrls(t.src);
    if (!segs.length) { console.log('  无分片，跳过'); continue; }
    // 取中间一片（避开首片可能被 prefetch 缓存）
    const seg = segs[segs.length - 1];
    const up = unwrap(seg.path);
    console.log('测试分片: ' + (up || seg.path).slice(-55) + '  片长=' + seg.dur + 's');

    if (up) {
      const a = await methodA(up);
      const aMbps = a.size ? (a.size * 8 / 1000 / (a.ms / 1000)).toFixed(2) : '?';
      console.log('  A 单连接整包     : ' + String(a.ms).padStart(6) + 'ms  ' + String(a.size).padStart(8) + 'B  ' + aMbps + 'Mbps ' + (a.err || '') + (a.status !== 200 ? ' status=' + a.status : ''));

      const b = await methodB(up, 4);
      const bMbps = b.size ? (b.size * 8 / 1000 / (b.ms / 1000)).toFixed(2) : '?';
      console.log('  B Range4路(0-0探测): ' + String(b.ms).padStart(6) + 'ms  ' + String(b.size).padStart(8) + 'B  ' + bMbps + 'Mbps ' + (b.mode || '') + (b.err || '') + (b.N ? '' : ''));

      const c = await methodC(up, 4);
      const cMbps = c.size ? (c.size * 8 / 1000 / (c.ms / 1000)).toFixed(2) : '?';
      console.log('  C 当前实现(900K探测): ' + String(c.ms).padStart(6) + 'ms  ' + String(c.size).padStart(8) + 'B  ' + cMbps + 'Mbps ' + (c.mode || '') + (c.err || ''));

      // 提速倍数
      if (a.ms && b.ms) console.log('  >> B 相对 A 提速: ' + (a.ms / b.ms).toFixed(2) + 'x    C 相对 A: ' + (a.ms / c.ms).toFixed(2) + 'x');
    }

    const d = await methodD(seg.path);
    const dMbps = d.size ? (d.size * 8 / 1000 / (d.ms / 1000)).toFixed(2) : '?';
    console.log('  D 走代理8321     : ' + String(d.ms).padStart(6) + 'ms  ' + String(d.size).padStart(8) + 'B  ' + dMbps + 'Mbps ' + (d.err || '') + (d.status !== 200 ? ' status=' + d.status : ''));
  }
  console.log('\n完成。');
})();
