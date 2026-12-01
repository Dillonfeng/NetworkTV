const https = require('https');
function get(u, hdr={}) {
  return new Promise(res => {
    const req = https.get(u, { headers: Object.assign({ 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.qtv.com.cn/' }, hdr), timeout: 8000 }, r => {
      let body = '', bytes=0;
      r.on('data', d => { bytes += d.length; body += d; });
      r.on('end', () => res({ status: r.statusCode, bytes, body, ct: r.headers['content-type'] }));
    });
    req.on('timeout', () => { req.destroy(); res({ timeout: true }); });
    req.on('error', e => res({ error: e.message }));
  });
}
(async () => {
  const cands = [
    'https://hlspull.qtv.com.cn/gwepn2sr/channel/qtv1at/index.m3u8',
    'https://video10.qtv.com.cn/drm/qtv1at/manifest.m3u8',
  ];
  for (const u of cands) {
    const r = await get(u);
    console.log('===', u);
    console.log('  ', r.status || r.error || r.timeout, 'bytes=', r.bytes, 'ct=', r.ct);
    if (r.body) console.log('  body:', r.body.slice(0, 300).replace(/\n/g,' | '));
  }
})();
