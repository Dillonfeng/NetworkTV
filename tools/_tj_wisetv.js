// wisetv 403 细节：响应头/体、参数变体、Referer/UA 影响
const http = require('http');
const { URL } = require('url');
const UA_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const UA_BOX = 'Mozilla/5.0 (Linux; Android 9; IPTV) AppleWebKit/537.36';
const HOST = 'live-bd.wisetv.com.cn';
const now = Math.floor(Date.now() / 1000);

function get(path, headers) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let rq;
    try {
      rq = http.get({ host: HOST, path, headers: Object.assign({ 'User-Agent': UA_PC }, headers || {}), timeout: 10000 }, (r) => {
        const chunks = []; r.on('data', (c) => chunks.push(c));
        r.on('end', () => fin({
          code: r.statusCode,
          server: r.headers.server || '-',
          ct: r.headers['content-type'] || '-',
          len: r.headers['content-length'] || '-',
          body: Buffer.concat(chunks).toString('utf8').replace(/\s+/g, ' ').slice(0, 220)
        }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const cases = [
    ['空参数', '/TJIPTV/TJXW.m3u8?secret=&timestamp='],
    ['无参数', '/TJIPTV/TJXW.m3u8'],
    ['仅timestamp', '/TJIPTV/TJXW.m3u8?timestamp=' + now],
    ['secret=now+timestamp', '/TJIPTV/TJXW.m3u8?secret=' + now + '&timestamp=' + now],
    ['空+Referer北方网', '/TJIPTV/TJXW.m3u8?secret=&timestamp=', { 'Referer': 'http://www.enorth.com.cn/' }],
    ['空+盒UA', '/TJIPTV/TJXW.m3u8?secret=&timestamp=', { 'User-Agent': UA_BOX }],
    ['根路径', '/'],
    ['目录', '/TJIPTV/'],
    ['大写后缀', '/TJIPTV/tjxw.m3u8?secret=&timestamp=']
  ];
  for (const [name, p, h] of cases) {
    const r = await get(p, h);
    console.log((name + '                    ').slice(0, 22), JSON.stringify(r).slice(0, 260));
  }
})();
