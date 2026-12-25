const http = require('http');
const crypto = require('crypto');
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
  const t = Math.floor(Date.now() / 1000);
  const sign = crypto.createHash('md5').update('fungolive' + t).digest('hex');
  const path = '/channel/get_df_channel_by_province?province=' + encodeURIComponent('河南') + '&uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + sign;
  const r = await get('nowtv-new.xiaoyouzb.cn', path);
  const j = JSON.parse(r.body);
  const list = JSON.parse(dec(j.data));
  console.log('HTTP', r.code, 'code', j.code, '频道数', list.length);
  console.log('字段', Object.keys(list[0]).join(','));
  console.log('样例', JSON.stringify(list[0]).slice(0, 300));
  require('fs').writeFileSync('E:/Home PC/NetworkTV/tools/_henan_yuntu.json', JSON.stringify(list, null, 1), 'utf8');
})();
