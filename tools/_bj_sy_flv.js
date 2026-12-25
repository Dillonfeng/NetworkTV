// 顺义旧签名 FLV：看响应头是否到达、是否真的开始推流
const https = require('https');
const http = require('http');
const ROOM = 'f37b95ea2af059da38e70df4f20bd1d6';
const OLD = 'auth_key=1697077107-0-0-dff3093c02963f5b450b3098a2636bb4';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function probe(proto, path, ms) {
  return new Promise((res) => {
    const lib = proto === 'https' ? https : http;
    const t0 = Date.now();
    let done = false;
    const fin = (v) => { if (!done) { done = true; res(v); } };
    let bytes = 0, chunks = 0;
    const rq = lib.get(proto + '://livepgc.chinamcache.com' + path, {
      headers: { 'User-Agent': UA }, timeout: ms, rejectUnauthorized: false
    }, (r) => {
      console.log('  响应头', proto, path.slice(0, 40), '->', r.statusCode, 'ct=' + (r.headers['content-type'] || '-'), 'server=' + (r.headers.server || '-'), '+' + (Date.now() - t0) + 'ms');
      r.on('data', (c) => { bytes += c.length; chunks++; });
      r.on('end', () => fin({ note: 'end', bytes }));
      setTimeout(() => { try { r.destroy(); } catch (e) {} fin({ note: 'data-cut', bytes, chunks }); }, ms);
    });
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ note: 'req-timeout' }); });
    rq.on('error', (e) => fin({ note: 'err', err: e.code || e.message, bytes }));
  });
}
(async () => {
  console.log('A. https + 旧签名 flv（等 20s）');
  console.log(await probe('https', '/pgc/' + ROOM + '.flv?' + OLD, 20000));
  console.log('B. http + 旧签名 flv（等 15s）');
  console.log(await probe('http', '/pgc/' + ROOM + '.flv?' + OLD, 15000));
  console.log('C. https + 旧签名 m3u8（等 15s）');
  console.log(await probe('https', '/pgc/' + ROOM + '.m3u8?' + OLD, 15000));
})();
