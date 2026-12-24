// 批量检测 CH 里所有咪咕 pid（按 CH 条目解析）
// 终端参数必须与 main.js 一致：web 优先（android 组合会被服务端 401「请更新至最新版本」，
// 与所在网络无关；用 android 跑会得到「全 401」的假结论，见 HANDOFF §19.1）
const fs = require('fs');
const https = require('https');
const crypto = require('crypto');

const APP = process.env.MIGU_APPV || '2600034600';
const TERM = process.env.MIGU_TERM || 'web';
const MIGU_UA = TERM === 'android'
  ? 'okhttp/3.12.0'
  : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
let h = fs.readFileSync('tv_ui.html', 'utf8');
const i = h.indexOf('var CH=[');
const s = h.indexOf('[', i);
let d = 0, j = s, inStr = false, q = '';
for (; j < h.length; j++) {
  const c = h[j];
  if (inStr) { if (c === '\\') { j++; continue; } if (c === q) inStr = false; continue; }
  if (c === '"' || c === "'") { inStr = true; q = c; continue; }
  if (c === '[') d++; else if (c === ']') { d--; if (d === 0) { j++; break; } }
}
const CH = eval(h.slice(s, j));
const pairs = [];
for (const row of CH) {
  const m = String(row[5] || '').match(/\/migu\?pid=(\d+)/);
  if (m) pairs.push({ nm: row[0], pid: m[1] });
}
console.log('咪咕源频道数', pairs.length);

function play(pid, appv, rateType) {
  return new Promise((resolve) => {
    const ts = String(Date.now());
    const clientId = crypto.createHash('md5').update(String(Date.now())).digest('hex');
    const inner = crypto.createHash('md5').update(ts + pid + appv.substring(0, 8)).digest('hex');
    const salt = ('000000' + Math.floor(Math.random() * 1000000)).slice(-6) + '25';
    const suffix = '2cac4f2c6c3346a5b34e085725ef7e33migu' + salt.substring(0, 4);
    const sign = crypto.createHash('md5').update(inner + suffix).digest('hex');
    const api = 'https://play.miguvideo.com/playurl/v1/play/playurl?sign=' + sign + '&rateType=' + (rateType || 3) + '&contId=' + pid + '&timestamp=' + ts + '&salt=' + salt + '&flvEnable=false&super4k=false';
    const rq = https.get(api, {
      timeout: 8000,
      headers: {
        AppVersion: appv, TerminalId: TERM,
        'X-UP-CLIENT-CHANNEL-ID': appv + '-99000-201600010010028',
        ClientId: clientId, appCode: 'miguvideo_default_' + TERM,
        'User-Agent': MIGU_UA, accept: '*/*',
      },
    }, (up) => {
      let x = '';
      up.on('data', (c) => x += c);
      up.on('end', () => {
        try {
          const o = JSON.parse(x);
          const u = o.body && o.body.urlInfo && o.body.urlInfo.url;
          resolve({ code: o.code, msg: String(o.message || '').slice(0, 26), hasUrl: !!u, rate: o.body && o.body.urlInfo && o.body.urlInfo.rateType });
        } catch (e) { resolve({ code: 'parse', msg: x.slice(0, 40) }); }
      });
    });
    rq.on('error', (e) => resolve({ code: 'err', msg: e.code || e.message }));
    rq.on('timeout', () => { rq.destroy(); resolve({ code: 'timeout' }); });
  });
}

(async () => {
  let ok = 0, bad = 0;
  const badList = [];
  for (const p of pairs) {
    const r = await play(p.pid, APP);
    const good = !!r.hasUrl;
    if (good) ok++; else { bad++; badList.push(p); }
    console.log((good ? 'OK  ' : 'BAD ') + r.code + ' ' + p.nm + ' pid=' + p.pid + ' ' + (r.msg || '') + (r.rate ? ' rate=' + r.rate : ''));
  }
  console.log('\n可用', ok, '不可用', bad, '| AppVersion', APP, '| 终端', TERM);
  if (badList.length) console.log('不可用清单: ' + badList.map((x) => x.nm + '=' + x.pid).join(', '));
})();
