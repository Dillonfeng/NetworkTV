// 对比同一分片：直连单连接 vs 经代理（4 连接并发）
const http = require('http'), https = require('https');
const { URL } = require('url');
try { require('../main.js'); } catch (e) {}

function req(url, timeout) {
  return new Promise((resolve) => {
    let x;
    try { x = new URL(url); } catch (e) { return resolve({ error: 'badurl' }); }
    const lib = x.protocol === 'https:' ? https : http;
    const t0 = Date.now();
    let r;
    try {
      r = lib.request({ method: 'GET', hostname: x.hostname, port: x.port, path: x.pathname + x.search,
        timeout: timeout || 40000, headers: { 'User-Agent': 'Mozilla/5.0' } }, (msg) => {
        if (msg.statusCode >= 300 && msg.statusCode < 400 && msg.headers.location) {
          msg.resume(); req(new URL(msg.headers.location, x).href, timeout).then(resolve); return;
        }
        const c = []; let n = 0;
        msg.on('data', d => { n += d.length; c.push(d); });
        msg.on('end', () => resolve({ status: msg.statusCode, size: n, body: Buffer.concat(c), ms: Date.now() - t0, finalUrl: url }));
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
const PX = u => 'http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(u);

async function run(label, manUrl) {
  console.log('\n########## ' + label + ' ##########');
  const man = await req(manUrl, 15000);
  if (man.error || man.status !== 200 || !man.body) { console.log('playlist ' + (man.error || man.status)); return; }
  const segs = parseSegs(man.body.toString('utf8'), man.finalUrl || manUrl);
  if (!segs.length) { console.log('无分片'); return; }
  const seg = segs[segs.length - 1];
  const name = seg.split('/').pop().split('?')[0];
  console.log('分片: ' + name);

  const direct = await req(seg, 45000);
  console.log('直连单连接: ' + (direct.error || (direct.ms + 'ms  ' + (direct.size / 1024).toFixed(0) + 'KB')));

  const viaProxy = await req(PX(seg), 45000);
  console.log('经代理并发: ' + (viaProxy.error || (viaProxy.ms + 'ms  ' + (viaProxy.size / 1024).toFixed(0) + 'KB')));

  if (!direct.error && !viaProxy.error && direct.ms && viaProxy.ms) {
    console.log('=> 代理相对直连: ' + (direct.ms / viaProxy.ms).toFixed(2) + 'x  (大小一致: ' + (direct.size === viaProxy.size) + ')');
  }
}

(async () => {
  for (let i = 0; i < 25; i++) {
    const p = await req('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent('http://127.0.0.1:1/x'), 2000);
    if (!p.error || p.error.indexOf('ECONNREFUSED') < 0) break;
    await new Promise(r => setTimeout(r, 300));
  }
  await run('CCTV-2 @198.204', 'http://198.204.228.26/live/cctv2hd.m3u8');
  await run('CCTV-8 @192.151', 'http://192.151.150.154/live/cctv8hd.m3u8');
  await run('CCTV-1 @173.208', 'http://173.208.212.130:8181/720p/cctv1.m3u8');
})();
