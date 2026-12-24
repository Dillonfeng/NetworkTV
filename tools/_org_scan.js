// 扫描 litenews 机构号，输出各 org 下频道名（找济南等市台）
const https = require('https');
const fs = require('fs');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const API = 'https://app.litenews.cn/v1/app/play/tv/live?_orgid_=';
const FROM = Number(process.argv[2] || 1);
const TO = Number(process.argv[3] || 600);
const OUT = process.argv[4] || 'tools/_org_scan.json';

function get(org) {
  return new Promise(res => {
    const req = https.get(API + org, { headers: { 'User-Agent': UA, Referer: 'http://www.qwmedia.cn/tv.html?tv' }, timeout: 12000 }, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => {
        try {
          const o = JSON.parse(d);
          const list = (o && o.data) || [];
          res({ org, names: list.map(x => x.name), urls: list.map(x => x.stream) });
        } catch (e) { res({ org, err: 'parse' }); }
      });
    });
    req.on('error', e => res({ org, err: e.message }));
    req.on('timeout', () => { req.destroy(); res({ org, err: 'timeout' }); });
  });
}

(async () => {
  const queue = [];
  for (let i = FROM; i <= TO; i++) queue.push(i);
  const out = [];
  const CONC = 8;
  async function worker() {
    while (queue.length) {
      const org = queue.shift();
      out.push(await get(org));
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  out.sort((a, b) => a.org - b.org);
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  const hit = out.filter(x => x.names && x.names.length);
  console.log('有频道的机构=' + hit.length + ' / 扫描=' + out.length);
  for (const h of hit) console.log(h.org + '\t' + h.names.join(' | '));
})();