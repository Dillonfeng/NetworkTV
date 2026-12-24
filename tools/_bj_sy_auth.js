// 顺义 PGC 流鉴权探测：无签名直连 / 换协议 / 换时间戳 / 不同 Referer
// 目的：判断 auth_key 是「必须每次现签」还是「可以免鉴权直连」
const http = require('http');
const https = require('https');
const { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const BASE = 'livepgc.chinamcache.com';
const ROOM = 'f37b95ea2af059da38e70df4f20bd1d6';
const OLD = 'auth_key=1697077107-0-0-dff3093c02963f5b450b3098a2636bb4';

console.log('旧 auth_key 时间戳 =', new Date(1697077107 * 1000).toISOString());

function get(u, headers) {
  return new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    let url; try { url = new URL(u); } catch (e) { return fin({ err: 'badurl' }); }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, {
        headers: Object.assign({ 'User-Agent': UA }, headers || {}),
        timeout: 10000, rejectUnauthorized: false
      }, (r) => {
        let d = ''; r.setEncoding('utf8');
        r.on('data', (c) => { if (d.length < 600) d += c; });
        r.on('end', () => fin({ code: r.statusCode, ct: r.headers['content-type'] || '', body: d.replace(/\s+/g, ' ').slice(0, 100) }));
      });
    } catch (e) { return fin({ err: e.message }); }
    rq.on('timeout', () => { try { rq.destroy(); } catch (e) {} fin({ err: 'timeout' }); });
    rq.on('error', (e) => fin({ err: e.code || e.message }));
  });
}

(async () => {
  const tests = [
    ['旧签名-原样', 'https://' + BASE + '/pgc/' + ROOM + '.flv?' + OLD, {}],
    ['无签名-flv', 'https://' + BASE + '/pgc/' + ROOM + '.flv', {}],
    ['无签名-m3u8', 'https://' + BASE + '/pgc/' + ROOM + '.m3u8', {}],
    ['http无签名-flv', 'http://' + BASE + '/pgc/' + ROOM + '.flv', {}],
    ['http无签名-m3u8', 'http://' + BASE + '/pgc/' + ROOM + '.m3u8', {}],
    ['旧签名-m3u8', 'https://' + BASE + '/pgc/' + ROOM + '.m3u8?' + OLD, {}],
    ['无签名-flv+Referer', 'https://' + BASE + '/pgc/' + ROOM + '.flv', { Referer: 'https://www.bjshy.gov.cn/' }],
    ['无签名-flv+移动UA', 'https://' + BASE + '/pgc/' + ROOM + '.flv', { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15' }]
  ];
  for (const [name, u, h] of tests) {
    const r = await get(u, h);
    console.log((name + '                    ').slice(0, 22), JSON.stringify(r));
  }
})();
