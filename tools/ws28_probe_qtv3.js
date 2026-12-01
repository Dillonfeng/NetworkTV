const https = require('https');
function get(u) {
  return new Promise(res => {
    const req = https.get(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 10000 }, r => {
      let body = ''; r.on('data', d => body += d); r.on('end', () => res({ status: r.statusCode, body }));
    });
    req.on('timeout', () => { req.destroy(); res({ timeout: true }); });
    req.on('error', e => res({ error: e.message }));
  });
}
(async () => {
  const js = [
    'https://www.qtv.com.cn/shouye/js/DHYPlayer/player.min.js?d=904',
    'https://www.qtv.com.cn/shouye/js/DHYPlayer/main.84f9f549.min.js',
  ];
  for (const u of js) {
    const r = await get(u);
    console.log('===', u, r.status || r.error, 'len', r.body ? r.body.length : 0);
    if (!r.body) continue;
    const kws = r.body.match(/[^\s,;{}()]*(m3u8|https?:\/\/[^"'\\]*|\/[a-z0-9_/]*api[a-z0-9_/]*|channelId|channelName|getLive|liveUrl|streamUrl|playUrl)[^\s,;{}()]*/gi) || [];
    [...new Set(kws)].slice(0, 50).forEach(x => console.log('  ', x.slice(0, 120)));
  }
})();
