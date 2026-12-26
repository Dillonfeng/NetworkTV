// 打印指定 tvId 的全部源（含 @@ 头与备用源）
const http = require('http'), https = require('https'), crypto = require('crypto');
function one(u) {
  return new Promise(res => {
    let done = false; const fin = o => { if (!done) { done = true; res(o) } };
    let r;
    try {
      r = http.get(u, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 12000 }, x => {
        const ch = []; x.on('data', c => ch.push(c)); x.on('end', () => fin({ code: x.statusCode, body: Buffer.concat(ch) }));
      });
    } catch (e) { return fin({ code: 0, err: e.message }) }
    r.on('timeout', () => { try { r.destroy() } catch (e) {}; fin({ code: 0, err: 'timeout' }) });
    r.on('error', e => fin({ code: 0, err: e.message }));
  });
}
function qs() { const t = Math.floor(Date.now() / 1000); return 'uid=&s_ver=1.1.5&nwtime=' + t + '&sign=' + crypto.createHash('md5').update('fungolive' + t).digest('hex') }
function ytDec(d) { d = d.slice(2); d = d.slice(0, 20) + d.slice(21); return Buffer.from(d, 'base64').toString('utf8') }
(async () => {
  const list = process.argv.slice(2);
  for (const pair of list) {
    const [name, id] = pair.split(':');
    const r = await one('http://nowtv-new.xiaoyouzb.cn/channel/get_channel_source?tvId=' + id + '&' + qs());
    let o = null;
    try { o = JSON.parse(ytDec(JSON.parse(r.body.toString()).data)) } catch (e) { console.log(name, id, '解析失败'); continue }
    const ls = (o.sourceLabels || []).map(x => x.source).filter(Boolean);
    console.log('\n== ' + name + ' (' + id + ')  源数 ' + ls.length);
    ls.forEach((s, i) => console.log('  [' + i + '] ' + s));
  }
})();
