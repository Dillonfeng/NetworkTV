// 探测北斗融媒 H5 直播页
const https = require('https'), http = require('http'), { URL } = require('url');
const UA = 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36';
function get(u, to) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: to || 12000, rejectUnauthorized: false }, r => {
        const ch = []; r.on('data', c => { if (ch.length < 300) ch.push(c) });
        r.on('end', () => fin({ code: r.statusCode, body: Buffer.concat(ch).toString('utf8') }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const targets = [
    'https://lnbdy.bdy.lnyun.com.cn/NRpaisss/weblink/',
    'https://lnbdy.bdy.lnyun.com.cn/NRpaisss/weblink/index.html',
    'https://lnbdy.bdy.lnyun.com.cn/NRpaisss/weblink/live.html',
    'https://lnbdy.bdy.lnyun.com.cn/',
    'http://bdrm.bdy.lnyun.com.cn/',
    'https://bdrm.bdy.lnyun.com.cn/'
  ];
  for (const u of targets) {
    const r = await get(u);
    console.log('\n==', u, '->', r.code || r.err);
    if (r.body) {
      const b = r.body;
      const t = (b.match(/<title>([^<]*)/) || [])[1] || '';
      if (t) console.log('   title:', t);
      const m3 = b.match(/https?:\/\/[^"'\s<>]{6,140}\.m3u8[^"'\s<>]{0,50}/gi) || [];
      if (m3.length) [...new Set(m3)].slice(0, 4).forEach(x => console.log('   M3U8:', x));
      const api = b.match(/["'][^"']{0,50}(?:live|channel|tv)[^"']{0,60}\.(?:do|json|action)["']/gi) || [];
      if (api.length) [...new Set(api)].slice(0, 4).forEach(x => console.log('   API:', x));
      console.log('   片段:', b.replace(/\s+/g, ' ').slice(0, 200));
    }
  }
})();
