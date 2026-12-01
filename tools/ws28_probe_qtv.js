const http = require('http'), https = require('https'), url = require('url');
function get(u) {
  return new Promise(res => {
    const lib = u.startsWith('https') ? https : http;
    const req = lib.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, timeout: 10000 }, r => {
      let body = '';
      r.on('data', d => body += d);
      r.on('end', () => res({ status: r.statusCode, body, headers: r.headers }));
    });
    req.on('timeout', () => { req.destroy(); res({ timeout: true }); });
    req.on('error', e => res({ error: e.message }));
  });
}
(async () => {
  const pages = [
    'https://www.qtv.com.cn/live/tv/index.shtml',
    'https://www.qtv.com.cn/live/tv/jingji.shtml',
  ];
  for (const p of pages) {
    const r = await get(p);
    console.log('===', p, r.status || r.error || r.timeout, 'len', r.body ? r.body.length : 0);
    if (!r.body) continue;
    const matches = r.body.match(/[^\s"'()]*(m3u8|hls|live|stream|player|\.js)[^\s"'()]*/gi) || [];
    const uniq = [...new Set(matches)].slice(0, 60);
    uniq.forEach(x => console.log('  ', x));
  }
})();
