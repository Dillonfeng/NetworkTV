// 北京区县：变体直探（忽略证书、多路径、带浏览器头），看真实 HTTP 状态
const http = require('http');
const https = require('https');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(u, opt) {
  opt = opt || {};
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: Object.assign({ 'User-Agent': UA }, opt.headers || {}), timeout: opt.timeout || 10000, rejectUnauthorized: false }, (r) => {
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 5000) d += c; });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '', server: r.headers.server || '', body: d.replace(/\s+/g, ' ').slice(0, 120) }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
const T = [
  ['石景山https-k', 'https://live.sjsrm.com/bjsjs/sd/live.m3u8', { headers: { 'Referer': 'https://www.bjsjs.gov.cn/' } }],
  ['石景山http-首页', 'http://live.sjsrm.com/', {}],
  ['石景山https-首页', 'https://live.sjsrm.com/', {}],
  ['石景山-另一种', 'http://live.sjsrm.com/bjsjs/hd/live.m3u8', {}],
  ['怀柔http', 'http://pili-live-hdl.huairtv.com/bjhr/hrxw.m3u8', {}],
  ['怀柔https-带referer', 'https://pili-live-hdl.huairtv.com/bjhr/hrxw.m3u8', { headers: { 'Referer': 'https://www.bjhr.gov.cn/' } }],
  ['通州-带referer', 'http://pull.dayuntongzhou.com/live/tztv.m3u8', { headers: { 'Referer': 'http://www.bjtzh.gov.cn/' } }],
  ['通州-首页', 'http://pull.dayuntongzhou.com/', {}],
  ['房山-funhill.cn', 'http://www.funhill.cn/', {}],
  ['房山-funhill.com.cn', 'http://funhill.com.cn/', {}],
  ['房山-融媒旧', 'http://live.funhillrm.cn/2/sd/live.m3u8', {}],
  ['顺义-首页', 'http://livepgc.chinamcache.com/', {}]
];
(async () => {
  for (const [n, u, o] of T) {
    const r = await get(u, o);
    console.log((n + '                     ').slice(0, 22), JSON.stringify(r).slice(0, 190));
  }
})();
