// 房山融媒：找 24h 电视频道接口/页面
const http = require('http');
const https = require('https');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(u, ref) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const lib = u.startsWith('https') ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, 'Referer': ref || 'https://www.funhillrm.cn/' }, timeout: 12000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 307].includes(r.statusCode) && r.headers.location) { r.resume(); return fin({ code: r.statusCode, loc: r.headers.location }); }
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 400000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, body: d }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const urls = [
    'https://www.funhillrm.cn/folder97/live/',
    'https://www.funhillrm.cn/news/folder60/',
    'https://mapinew.funhillrm.cn/api/open/fs/tv_list.php',
    'https://mapinew.funhillrm.cn/api/open/fs/channel_list.php',
    'https://mapinew.funhillrm.cn/api/open/fs/live_tv.php'
  ];
  for (const u of urls) {
    const r = await get(u);
    const b = r.body || '';
    console.log('==', u, '->', r.code || r.err, 'bytes', b.length, r.loc || '');
    const m3 = b.match(/m3u8[^"'<> ]{0,40}/g);
    if (m3) console.log('   m3u8:', m3.slice(0, 5).join(' | '));
    const tv = b.match(/(电视直播|房山电视台|直播频道|channel[_-]?id|stream[^"'<>]{0,30})/g);
    if (tv) console.log('   hint:', [...new Set(tv)].slice(0, 8).join(' | '));
    if (r.code === 200 && /json/.test(r.body.slice(0, 1) === '[' ? 'json' : '')) console.log('   json head:', b.slice(0, 200));
  }
})();
