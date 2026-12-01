// 探测各源站是否支持 Range 分段（决定并发下载能否生效）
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
        timeout: timeout || 20000, headers: Object.assign({ 'User-Agent': 'Mozilla/5.0' }, headers || {})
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
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, base).href; } catch (e) { u = t; }
    out.push(u);
  }
  return out;
}

const HOSTS = [
  ['198.204.228.26', 'http://198.204.228.26/live/cctv2hd.m3u8'],
  ['74.91.26.218', 'http://74.91.26.218:82/live/cctv9hd.m3u8'],
  ['192.151.150.154', 'http://192.151.150.154/live/cctv8hd.m3u8'],
  ['63.141.230.178', 'http://63.141.230.178:82/gslb/zbdq5.m3u8?id=cctv6hd'],
  ['38.75.136.137', 'http://38.75.136.137:98/gslb/dsdqbv/cctv13hd.m3u8?auth=test20251009'],
  ['173.208.212.130', 'http://173.208.212.130:8181/720p/cctv1.m3u8'],
];

(async () => {
  for (const [label, manUrl] of HOSTS) {
    const man = await req(manUrl, {}, 12000);
    if (man.error || man.status !== 200 || !man.body || !man.body.includes('#EXTM3U')) {
      console.log(label.padEnd(18) + ' playlist ' + (man.error || man.status));
      continue;
    }
    const segs = parseSegs(man.body.toString('utf8'), man.finalUrl);
    if (!segs.length) { console.log(label.padEnd(18) + ' 无分片'); continue; }
    const seg = segs[segs.length - 1];
    const probe = await req(seg, { Range: 'bytes=0-1023' }, 15000);
    const rangeOK = probe.status === 206;
    const ar = probe.h && (probe.h['accept-ranges'] || '-');
    // 分片真实大小
    const full = await req(seg, {}, 30000);
    const kb = full.error ? 0 : Math.round(full.size / 1024);
    console.log(label.padEnd(18) + ' Range=' + (rangeOK ? '✅' : '❌') + '  accept-ranges=' + ar + '  分片=' + kb + 'KB  单连接=' + (full.ms || 0) + 'ms');
    if (rangeOK && full.size > 300 * 1024) {
      const N = 4, chunk = Math.ceil(full.size / N), t0 = Date.now();
      const jobs = [];
      for (let i = 0; i < N; i++) {
        const a = i * chunk, b = Math.min(full.size - 1, (i + 1) * chunk - 1);
        jobs.push(req(seg, { Range: 'bytes=' + a + '-' + b }, 30000));
      }
      const rs = await Promise.all(jobs);
      const ms = Date.now() - t0;
      let ok = rs.every(r => r.status === 206 && r.size > 0);
      console.log('                   N=4: ' + ms + 'ms  ' + (ok ? '提速 ' + (full.ms / ms).toFixed(2) + 'x' : '部分失败'));
    }
  }
})();
