// 深挖大连天健网：找所有直播/视频相关链接与接口
const http = require('http'), https = require('https'), { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
const BASE = 'https://www.dltv.cn';
function get(u, depth) {
  depth = depth || 0;
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 12000, rejectUnauthorized: false }, r => {
        if ([301, 302, 307].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString() } catch (e) { return fin({ err: 'badloc' }) }
          return get(nx, depth + 1).then(fin);
        }
        const ch = []; r.on('data', c => { if (ch.length < 1500) ch.push(c) });
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(ch) }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const r = await get(BASE + '/');
  if (r.err) { console.log('ERR', r.err); return }
  const b = r.buf.toString('utf8');
  console.log('首页 HTTP', r.code, 'bytes', r.buf.length);
  // 所有链接
  const links = [...new Set([...b.matchAll(/href=["']([^"'#]{2,120})["']/gi)].map(m => m[1]))];
  const liveish = links.filter(l => /live|zhibo|直播|video|shipin|tv|channel|program/i.test(l));
  console.log('总链接', links.length, '| 直播/视频相关', liveish.length);
  liveish.slice(0, 25).forEach(l => console.log('  ', l));
  // 页面里的接口/配置
  const js = [...new Set([...b.matchAll(/src=["']([^"']+\.js[^"']*)["']/gi)].map(m => m[1]))];
  console.log('JS:', js.slice(0, 10).join(' | '));
  const api = [...new Set(b.match(/["'][^"']{0,60}(?:api|interface|ajax|getLive|channel)[^"']{0,60}["']/gi) || [])];
  console.log('API 线索:', api.slice(0, 10).join('\n  '));
})();
