const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function dec(d) { d = d.slice(2); d = d.slice(0, 20) + d.slice(21); return Buffer.from(d, 'base64').toString('utf8'); }
function get(host, path) {
  return new Promise((resolve, reject) => {
    http.get({ host, path, headers: { 'User-Agent': UA }, timeout: 12000 }, (r) => {
      let d = ''; r.on('data', (c) => d += c);
      r.on('end', () => resolve({ code: r.statusCode, body: d }));
    }).on('error', reject).on('timeout', function () { this.destroy(new Error('timeout')); });
  });
}
(async () => {
  const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_henan_yuntu.json', 'utf8'));
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('fungolive' + t).digest('hex');
  for (const idx of [36, 53, 101, 79, 126]) {
    const c = list[idx];
    const id = c.contentId;
    const r = await get('nowtv-new.xiaoyouzb.cn', '/channel/get_channel_source?tvId=' + id + '&uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + sign);
    let srcs = [];
    try { srcs = (JSON.parse(dec(JSON.parse(r.body).data)).sourceLabels || []).map(x => x.source); } catch (e) { srcs = ['DECODE FAIL ' + r.body.slice(0, 60)]; }
    console.log('[' + idx + '] ' + (c.tvName || c.title) + ' id=' + id);
    srcs.forEach((s, i) => console.log('   ' + i + ' ' + s));
  }
})();
