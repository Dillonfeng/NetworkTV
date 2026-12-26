// 从 dlrm 静态 JS 找 API 基址与直播接口
const https = require('https'), http = require('http'), { URL } = require('url');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';
const JSS = [
  'https://nginx-dlrm.dlrm.cn/dlrm/site2/templateRes/202609/14/269/asset/js/webContent.js',
  'https://nginx-dlrm.dlrm.cn/dlrm/site2/templateRes/202609/14/269/asset/js/indexUi.js',
  'https://nginx-dlrm.dlrm.cn/dlrm/site2/templateRes/202609/14/269/asset/js/doEncrypt.js'
];
function get(u) {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    let url; try { url = new URL(u) } catch (e) { return fin({ err: 'badurl' }) }
    const lib = url.protocol === 'https:' ? https : http;
    let rq;
    try {
      rq = lib.get(u, { headers: { 'User-Agent': UA, 'Referer': 'https://www.dltv.cn/' }, timeout: 15000, rejectUnauthorized: false }, r => {
        const ch = []; r.on('data', c => { if (ch.length < 800) ch.push(c) });
        r.on('end', () => fin({ code: r.statusCode, text: Buffer.concat(ch).toString('utf8') }));
      });
    } catch (e) { return fin({ err: e.message }) }
    rq.on('timeout', () => { try { rq.destroy() } catch (e) {}; fin({ err: 'timeout' }) });
    rq.on('error', e => fin({ err: e.code || e.message }));
  });
}
(async () => {
  const allHosts = new Set(), allPaths = new Set();
  for (const u of JSS) {
    const r = await get(u);
    if (r.err) { console.log('ERR', u.split('/').pop(), r.err); continue }
    const b = (r.text || '').toString();
    console.log('\n==', u.split('/').pop(), r.code, b.length, 'bytes');
    [...b.matchAll(/https?:\/\/([a-zA-Z0-9._-]{4,50})/g)].forEach(m => allHosts.add(m[1]));
    [...b.matchAll(/["'](\/?[a-zA-Z][a-zA-Z0-9_/-]{4,70})["']/g)].forEach(m => { if (/live|list|channel|program|video|column|nav|index|detail/i.test(m[1])) allPaths.add(m[1]) });
  }
  console.log('\n=== JS 里的域名 ===');
  [...allHosts].filter(h => !/w3\.org|jsdelivr|google|baidu|qq\.com/i.test(h)).slice(0, 25).forEach(h => console.log('  ', h));
  console.log('\n=== JS 里的接口路径 ===');
  [...allPaths].slice(0, 30).forEach(p => console.log('  ', p));
})();
