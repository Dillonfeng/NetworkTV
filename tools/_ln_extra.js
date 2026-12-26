// 取源并判定：辽宁卫视47 / 辽宁生活92357 / 朝阳新闻综合192553
const http = require('http'), https = require('https'), crypto = require('crypto'), fs = require('fs');
function one(u, to) {
  return new Promise(res => {
    let done = false; const fin = o => { if (!done) { done = true; res(o) } };
    let r;
    try { r = (u.startsWith('https') ? https : http).get(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: to || 10000, rejectUnauthorized: false }, x => {
      const ch = []; x.on('data', c => ch.push(c)); x.on('end', () => fin({ code: x.statusCode, body: Buffer.concat(ch), loc: x.headers.location }));
    }); } catch (e) { return fin({ code: 0, err: e.message }) }
    r.on('timeout', () => { try { r.destroy() } catch (e) {}; fin({ code: 0, err: 'timeout' }) });
    r.on('error', e => fin({ code: 0, err: e.message }));
  });
}
function qs() { const t = Math.floor(Date.now() / 1000); return 'uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + crypto.createHash('md5').update('fungolive' + t).digest('hex') }
function ytDec(d) { d = d.slice(2); d = d.slice(0, 20) + d.slice(21); return Buffer.from(d, 'base64').toString('utf8') }
(async () => {
  const out = [];
  for (const [name, id] of [['辽宁卫视', '47'], ['辽宁生活', '92357'], ['朝阳新闻综合', '192553']]) {
    const r = await one('http://nowtv-new.xiaoyouzb.cn/channel/get_channel_source?tvId=' + id + '&' + qs());
    let ls = [];
    try { ls = (JSON.parse(ytDec(JSON.parse(r.body.toString()).data)).sourceLabels || []).map(x => x.source).filter(Boolean) } catch (e) {}
    console.log('\n== ' + name + ' (' + id + ') 源数 ' + ls.length);
    ls.forEach(s => { console.log('   ', s.slice(0, 130)); out.push({ name: name, url: s.split('@@')[0] }) });
  }
  fs.writeFileSync(__dirname + '/_ln_extra.json', JSON.stringify(out, null, 1));
  console.log('\n已写 _ln_extra.json，条数', out.length);
})();
