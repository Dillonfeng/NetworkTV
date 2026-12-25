// 抓天津市互联网新闻信息服务单位许可名单，提取全部站点与 App
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
function get(u, depth) {
  depth = depth || 0;
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA }, timeout: 20000, rejectUnauthorized: false }, (r) => {
        if ([301, 302, 307].includes(r.statusCode) && r.headers.location && depth < 3) {
          r.resume(); let nx; try { nx = new URL(r.headers.location, u).toString(); } catch (e) { return fin({ err: 'badloc' }); }
          return get(nx, depth + 1).then(fin);
        }
        const chunks = []; r.on('data', (c) => { if (chunks.length < 900) chunks.push(c); });
        r.on('end', () => fin({ code: r.statusCode, buf: Buffer.concat(chunks) }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const urls = [
    'https://www.tjcac.gov.cn/wxdt/tjs/202601/t20260104_7213901.html',
    'https://www.tjcac.gov.cn/wsfw/hlwxwxxfw/202510/t20251009_7149021.html'
  ];
  for (const u of urls) {
    const r = await get(u);
    if (r.err) { console.log(u, 'ERR', r.err); continue; }
    // 页面可能是 UTF-8，先用 utf8 解
    let b = r.buf.toString('utf8');
    console.log('==', u.slice(-30), 'HTTP', r.code, 'bytes', r.buf.length);
    fs.writeFileSync(path.join(__dirname, '_tj_license.html'), b, 'utf8');
    // 提取表格里的站名+域名
    const domains = [...new Set(b.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9\-]{2,30}\.(?:com|cn|net|org|top|tv)(?:\.[a-z]{2})?/gi) || [])]
      .filter((x) => !/tjcac|tj\.gov|gov\.cn|w3\.org|qq\.com|weibo|douyin|baidu|sina/i.test(x));
    console.log('  域名词:', domains.slice(0, 30).join(' | '));
    // 站点名单（表格行文本）
    const txt = b.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ').split('\n').map((x) => x.trim()).filter((x) => x.length > 1);
    const idx = txt.findIndex((x) => /互联网站名单/.test(x));
    if (idx >= 0) console.log('  站点名单段:', txt.slice(idx, idx + 26).join(' / ').slice(0, 700));
  }
})();
