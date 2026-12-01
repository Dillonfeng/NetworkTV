// 测试：源是否支持 Range 分段，以及多连接并发下载能否突破单连接限速
const http = require('http'), https = require('https');
const { URL } = require('url');

function req(url, headers, timeout, maxRedir) {
  return new Promise((resolve) => {
    const x = new URL(url);
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    const r = lib.request({
      method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
      timeout: timeout || 30000, headers: Object.assign({ 'User-Agent': 'Mozilla/5.0' }, headers || {})
    }, (msg) => {
      if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location && (maxRedir === undefined ? 4 : maxRedir) > 0) {
        msg.resume();
        req(new URL(msg.headers.location, x).href, headers, timeout, (maxRedir === undefined ? 4 : maxRedir) - 1).then(resolve);
        return;
      }
      const c = [];
      msg.on('data', d => c.push(d));
      msg.on('end', () => resolve({ status: msg.statusCode, headers: msg.headers, body: Buffer.concat(c), ms: Date.now() - t0, finalUrl: url }));
      msg.on('error', () => resolve({ error: 'stremerr', ms: Date.now() - t0 }));
    });
    r.on('error', e => resolve({ error: e.message, ms: Date.now() - t0 }));
    r.on('timeout', () => { r.destroy(); resolve({ error: 'timeout', ms: Date.now() - t0 }); });
    r.end();
  });
}
function parseSegs(text, baseUrl) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t[0] === '#') continue;
    let u; try { u = new URL(t, baseUrl).href; } catch (e) { u = t; }
    out.push(u);
  }
  return out;
}

async function testOne(label, manUrl) {
  console.log('\n########## ' + label + ' ##########');
  const man = await req(manUrl, {}, 12000);
  if (man.error || man.status !== 200 || !man.body) { console.log('playlist 失败: ' + (man.error || man.status)); return; }
  const segs = parseSegs(man.body.toString('utf8'), man.finalUrl || manUrl);
  if (!segs.length) { console.log('无分片'); return; }
  const seg = segs[segs.length - 1];

  // 先普通全量下载（确认分片有效 + 拿大小）
  const t1 = Date.now();
  const single = await req(seg, {}, 40000);
  const singleMs = Date.now() - t1;
  const singleOK = single.status === 200 && single.body && single.body.length > 0;
  const total = single.body ? single.body.length : 0;
  console.log('分片:     ' + seg.slice(0, 100));
  console.log('单连接:   ' + singleMs + 'ms  ' + (total / 1024).toFixed(0) + 'KB  ' + (singleOK ? Math.round((total * 8) / singleMs) + 'kbps' : single.error || single.status));
  if (!singleOK) return;

  // Range 支持探测
  const probe = await req(seg, { Range: 'bytes=0-1023' }, 15000);
  const acceptsRange = probe.status === 206;
  console.log('Range 探测: status=' + probe.status + '  Accept-Ranges=' + (single.headers['accept-ranges'] || probe.headers['accept-ranges'] || '-') + '  => ' + (acceptsRange ? '✅ 支持分段' : '❌ 不支持'));
  if (!acceptsRange) return;

  // 4 连接 Range 并发
  const N = 4;
  const chunk = Math.ceil(total / N);
  const parts = [];
  const t2 = Date.now();
  const jobs = [];
  for (let i = 0; i < N; i++) {
    const s = i * chunk, e = Math.min(total - 1, (i + 1) * chunk - 1);
    jobs.push(req(seg, { Range: 'bytes=' + s + '-' + e }, 40000).then(r => ({ i, r })));
  }
  const rs = await Promise.all(jobs);
  const parMs = Date.now() - t2;
  let parBytes = 0, okAll = true;
  for (const { i, r } of rs) {
    if (r.status !== 206 || !r.body) { okAll = false; continue; }
    parts[i] = r.body; parBytes += r.body.length;
  }
  console.log('4连接并发: ' + parMs + 'ms  ' + (parBytes / 1024).toFixed(0) + 'KB  ' + (okAll ? Math.round((parBytes * 8) / parMs) + 'kbps' : '部分失败'));
  if (singleMs && parMs && okAll) console.log('=> 并发提速: ' + (singleMs / parMs).toFixed(2) + 'x');
}

(async () => {
  const targets = process.argv[2] ? [['自定义', process.argv[2]]] : [
    ['CCTV-13 @74.91', 'http://74.91.26.218:82/live/cctv13hd.m3u8'],
    ['CCTV-13 @38.75', 'http://38.75.136.137:98/gslb/dsdqbv/cctv13hd.m3u8?auth=test20251009'],
    ['CCTV-3 @198.204', 'http://198.204.228.26/live/cctv3hd.m3u8'],
  ];
  for (const [l, u] of targets) await testOne(l, u);
})();
