// 并行下载可行性实测：同一分片，单连接 vs N 连接 Range 并发
// 用法: node tools/_par_test.js [manifestUrl]
const http = require('http'), https = require('https');
const { URL } = require('url');

function req(url, headers, timeout, redirects) {
  return new Promise((resolve) => {
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    let r;
    try {
      r = lib.request({
        method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
        timeout: timeout || 20000, headers: Object.assign({ 'User-Agent': 'Mozilla/5.0', 'Accept': '*/*' }, headers || {})
      }, (msg) => {
        if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && (redirects === undefined ? 5 : redirects) > 0) {
          msg.resume();
          req(new URL(msg.headers.location, x).href, headers, timeout, (redirects === undefined ? 5 : redirects) - 1).then(resolve);
          return;
        }
        const c = []; let n = 0;
        msg.on('data', d => { n += d.length; c.push(d); });
        msg.on('end', () => resolve({ status: msg.statusCode, h: msg.headers, body: Buffer.concat(c), size: n, ms: Date.now() - t0, finalUrl: url }));
        msg.on('error', () => resolve({ error: 'stremerr', ms: Date.now() - t0 }));
      });
    } catch (e) { return resolve({ error: e.message }); }
    r.on('error', e => resolve({ error: e.message, ms: Date.now() - t0 }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout', ms: Date.now() - t0 }); });
    r.end();
  });
}
function parseSegs(text, base) {
  const out = []; let dur = 0;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith('#EXTINF:')) { dur = parseFloat(t.split(':')[1].split(',')[0]) || 0; continue; }
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, base).href; } catch (e) { u = t; }
    out.push({ u, dur }); dur = 0;
  }
  return out;
}

async function test(manUrl, label) {
  console.log('\n########## ' + label + ' ##########');
  const man = await req(manUrl, {}, 15000);
  if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) {
    console.log('playlist 失败: ' + (man.error || man.status)); return;
  }
  let base = man.finalUrl || manUrl;
  let segs = parseSegs(man.body.toString('utf8'), base);
  if (man.body.toString('utf8').includes('#EXT-X-STREAM-INF') && segs.length) {
    const lines = man.body.toString('utf8').split(/\r?\n/);
    let child = null;
    for (let i = 0; i < lines.length; i++) if (lines[i].includes('#EXT-X-STREAM-INF') && lines[i + 1]) { child = lines[i + 1].trim(); break; }
    if (child) {
      const sub = await req(new URL(child, base).href, {}, 15000);
      if (sub.status === 200 && sub.body) { base = sub.finalUrl; segs = parseSegs(sub.body.toString('utf8'), base); }
    }
  }
  if (!segs.length) { console.log('无分片'); return; }

  const seg = segs[segs.length - 1].u;
  console.log('分片: ' + seg.slice(0, 95));

  // 单连接
  const s1 = await req(seg, {}, 30000);
  if (s1.error || s1.status !== 200) { console.log('单连接失败: ' + (s1.error || s1.status)); return; }
  const total = s1.size;
  console.log('单连接:   ' + s1.ms + 'ms  ' + (total / 1024).toFixed(0) + 'KB  ' + Math.round(total * 8 / s1.ms) + 'kbps');

  // Range 支持
  const probe = await req(seg, { Range: 'bytes=0-1023' }, 15000);
  const rangeOK = probe.status === 206;
  console.log('Range:    status=' + probe.status + ' accept-ranges=' + (s1.h['accept-ranges'] || probe.h['accept-ranges'] || '-') + '  => ' + (rangeOK ? '✅ 支持' : '❌ 不支持'));
  if (!rangeOK) return;

  // N 连接并发
  for (const N of [4, 8]) {
    const chunk = Math.ceil(total / N);
    const t0 = Date.now();
    const jobs = [];
    for (let i = 0; i < N; i++) {
      const a = i * chunk, b = Math.min(total - 1, (i + 1) * chunk - 1);
      jobs.push(req(seg, { Range: 'bytes=' + a + '-' + b }, 30000).then(r => ({ i, r })));
    }
    const rs = await Promise.all(jobs);
    const ms = Date.now() - t0;
    let bytes = 0, okAll = true;
    for (const { r } of rs) { if (r.status !== 206 || !r.size) okAll = false; else bytes += r.size; }
    if (!okAll) { console.log('N=' + N + ':       部分分片失败'); continue; }
    console.log('N=' + N + ':       ' + ms + 'ms  ' + (bytes / 1024).toFixed(0) + 'KB  ' + Math.round(bytes * 8 / ms) + 'kbps   提速 ' + (s1.ms / ms).toFixed(2) + 'x');
  }
}

(async () => {
  const list = process.argv[2] ? [[process.argv[2], '自定义']] : [
    ['http://192.151.150.154/live/cctv13hd.m3u8', 'CCTV-13 @192.151'],
    ['http://74.91.26.218:82/live/cctv9hd.m3u8', 'CCTV-9 @74.91'],
    ['http://198.204.228.26/live/cctv2hd.m3u8', 'CCTV-2 @198.204'],
  ];
  for (const [u, l] of list) await test(u, l);
})();
