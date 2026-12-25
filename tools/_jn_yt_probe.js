const http = require('http'); const crypto = require('crypto'); const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function sg() { const t = Math.floor(Date.now() / 1000); return { t, sign: crypto.createHash('md5').update('fungolive' + t).digest('hex') }; }
function getJSON(url) {
  return new Promise(res => {
    const req = http.get(url, { headers: { 'User-Agent': UA }, timeout: 10000 }, r => {
      let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { res({ raw: d.slice(0, 200) }); } });
    });
    req.on('error', e => res({ err: e.message })); req.on('timeout', () => { req.destroy(); res({ err: 'timeout' }); });
  });
}
(async () => {
  const names = process.argv.slice(2);
  const out = {};
  for (const n of names) {
    const a = sg();
    const idu = 'http://nowtv-new.xiaoyouzb.net/channel/get_channel_id_by_name?name=' + encodeURIComponent(n) + '&uid=&s_ver=1.1.5&nwtime=' + a.t + '&sign=' + a.sign;
    const j = await getJSON(idu);
    if (!j.data) { console.log(n + '\t无ID\t' + JSON.stringify(j).slice(0, 120)); continue; }
    const id = String(j.data);
    const b = sg();
    const su = 'http://nowtv-new.xiaoyouzb.net/channel/get_channel_source?tvId=' + id + '&uid=&s_ver=1.1.5&nwtime=' + b.t + '&sign=' + b.sign;
    const s = await getJSON(su);
    let urls = [];
    const walk = o => { if (!o) return; if (typeof o === 'string') { if (/^https?:\/\//.test(o)) urls.push(o); return; } if (Array.isArray(o)) return o.forEach(walk); if (typeof o === 'object') return Object.values(o).forEach(walk); };
    walk(s);
    urls = Array.from(new Set(urls));
    out[n] = { id, urls };
    console.log(n + '\tid=' + id + '\t流数=' + urls.length);
    urls.slice(0, 4).forEach(u => console.log('    ' + u));
  }
  fs.writeFileSync('tools/_jn_yt_result.json', JSON.stringify(out, null, 1));
})();