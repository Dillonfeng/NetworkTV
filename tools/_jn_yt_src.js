const http = require('http'); const crypto = require('crypto');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function sg() { const t = Math.floor(Date.now() / 1000); return { t, sign: crypto.createHash('md5').update('fungolive' + t).digest('hex') }; }
function get(url) { return new Promise(res => { const r = http.get(url, { headers: { 'User-Agent': UA }, timeout: 10000 }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', e => res('ERR ' + e.message)); r.on('timeout', () => { r.destroy(); res('TIMEOUT'); }); }); }
(async () => {
  for (const id of process.argv.slice(2)) {
    const a = sg();
    const u = 'http://nowtv-new.xiaoyouzb.net/channel/get_channel_source?tvId=' + id + '&uid=&s_ver=1.1.5&nwtime=' + a.t + '&sign=' + a.sign;
    const d = await get(u);
    console.log('=== ' + id + ' len=' + d.length);
    console.log(d.slice(0, 900));
  }
})();