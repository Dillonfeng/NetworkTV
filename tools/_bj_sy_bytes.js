// 顺义旧签名 FLV：精确统计收到的字节数（判断是否在推流）
const https = require('https');
const ROOM = 'f37b95ea2af059da38e70df4f20bd1d6';
const OLD = 'auth_key=1697077107-0-0-dff3093c02963f5b450b3098a2636bb4';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const t0 = Date.now();
let bytes = 0, chunks = 0, head = null;
const rq = https.get('https://livepgc.chinamcache.com/pgc/' + ROOM + '.flv?' + OLD, {
  headers: { 'User-Agent': UA }, rejectUnauthorized: false
}, (r) => {
  console.log('响应头', r.statusCode, JSON.stringify(r.headers), '+' + (Date.now() - t0) + 'ms');
  head = r.statusCode;
  r.on('data', (c) => {
    bytes += c.length; chunks++;
    if (chunks <= 3) console.log('  数据块#' + chunks, c.length, 'B', '前16字节:', [...c.slice(0, 16)].map((x) => x.toString(16).padStart(2, '0')).join(' '), '+' + (Date.now() - t0) + 'ms');
  });
  r.on('end', () => { console.log('流结束 end，总字节', bytes); process.exit(0); });
});
rq.on('error', (e) => { console.log('错误', e.code || e.message, '已收字节', bytes); process.exit(1); });
setInterval(() => console.log('  ...', Math.round((Date.now() - t0) / 1000) + 's', '已收', bytes, 'B /', chunks, '块'), 5000);
setTimeout(() => { console.log('30s 到，总字节', bytes, '块数', chunks); try { rq.destroy(); } catch (e) {} process.exit(0); }, 30000);
