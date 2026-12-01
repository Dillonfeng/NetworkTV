const https = require('https');
function get(u) {
  return new Promise(res => {
    const req = https.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, timeout: 10000 }, r => {
      let body = ''; r.on('data', d => body += d); r.on('end', () => res({ status: r.statusCode, body }));
    });
    req.on('timeout', () => { req.destroy(); res({ timeout: true }); });
    req.on('error', e => res({ error: e.message }));
  });
}
(async () => {
  const r = await get('https://www.qtv.com.cn/live/tv/index.shtml');
  const body = r.body || '';
  // 提取所有 <script> 内联块
  const scripts = body.match(/<script[^>]*>([\s\S]*?)<\/script>/gi) || [];
  scripts.forEach((sc, i) => {
    if (/playerOption|url|m3u8|src|stream|channel/i.test(sc)) {
      console.log(`--- inline script ${i} ---`);
      console.log(sc.replace(/\s+/g,' ').slice(0, 1500));
    }
  });
  // 也抓外链 player js 引用
  const js = body.match(/src="([^"]*player[^"]*\.js[^"]*)"/gi) || [];
  console.log('js refs:', js);
})();
