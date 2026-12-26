// 探测 wan-dlrm.dlrm.cn 的直播接口
const https = require('https'), http = require('http'), { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
function get(u) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, 'Referer': 'https://www.dltv.cn/' }, timeout: 10000, rejectUnauthorized: false }, r => {
        const ch = []; r.on('data', c => { if (ch.length < 400) ch.push(c) });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '', text: Buffer.concat(ch).toString('utf8') }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const H = 'wan-dlrm.dlrm.cn';
  console.log('=== DNS/根 ===');
  const paths = ['/', '/api/', '/api/live/list', '/api/channel/list', '/api/v1/live', '/live', '/api/column/list',
    '/api/program/list', '/dlrm/api/live', '/api/live/channelList', '/api/liveChannel/list', '/api/media/live'];
  for (const p of paths) {
    const r = await get('https://' + H + p);
    const body = (r.text || '').replace(/\s+/g, ' ').slice(0, 110);
    console.log(('  ' + p).padEnd(32), r.code || r.err, (r.ct || '').slice(0, 22).padEnd(22), body);
  }
})();
