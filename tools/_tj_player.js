// 抓万视达播放页与 JS，找直播接口和签名算法
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36';
function get(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, 'Referer': 'http://live-py.tvl.tjyun.com/' }, timeout: 15000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 303, 307, 308].includes(r.statusCode) && r.headers.location && depth < 4) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return get(nx, depth + 1).then(fin);
        }
        const chunks = []; r.on('data', (c) => { if (chunks.length < 2000) chunks.push(c); });
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(chunks), final: u }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const pageUrl = 'http://live-py.tvl.tjyun.com/p/livePlayer.html';
  const r = await get(pageUrl);
  if (r.err) { console.log('播放页 ERR', r.err); return; }
  const b = r.buf.toString('utf8');
  console.log('播放页 HTTP', r.code, 'bytes', b.length, 'final', r.final);
  fs.writeFileSync(path.join(__dirname, '_tj_player.html'), b, 'utf8');
  const js = (b.match(/<script[^>]+src=["']([^"']+)["']/gi) || []).map((x) => (x.match(/src=["']([^"']+)/) || [])[1]);
  console.log('JS:', js.join(' | ').slice(0, 300));
  const urls = [...new Set(b.match(/https?:\/\/[^"'\s\\<>]{4,140}/g) || [])];
  console.log('页面 URL:', urls.slice(0, 10).join('\n  '));
  // 抓取前 3 个 JS
  for (const u of js.slice(0, 4)) {
    let full = u;
    if (!/^https?:\/\//.test(u)) { try { full = new URL(u, pageUrl).toString(); } catch (e) { continue; } }
    const jr = await get(full);
    if (jr.err) { console.log('  JS ERR', u, jr.err); continue; }
    const jb = jr.buf.toString('utf8');
    console.log('== JS', u.slice(-50), 'bytes', jb.length);
    const api = [...new Set(jb.match(/["'][^"']{0,60}(?:\.do|\.json|\.action|\/api\/)[^"']{0,80}["']/g) || [])];
    if (api.length) console.log('   API:', api.slice(0, 8).join('\n        ').slice(0, 400));
    const kw = jb.match(/.{50}(?:channelId|playUrl|m3u8|token|sign|appKey|appSecret|secret).{100}/gi) || [];
    kw.slice(0, 6).forEach((x) => console.log('   CTX:', x.replace(/\s+/g, ' ').slice(0, 170)));
    fs.writeFileSync(path.join(__dirname, '_tj_js_' + path.basename(u.split('?')[0])), jb, 'utf8');
  }
})();
