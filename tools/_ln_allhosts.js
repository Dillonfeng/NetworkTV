// 列出北斗 dex 里所有非 SDK 域名
const fs = require('fs'), path = require('path');
const OUT = process.argv[2];
const files = fs.readdirSync(OUT).filter(f => f.endsWith('.dex')).map(f => path.join(OUT, f));
const hosts = new Map();
for (const f of files) {
  const s = fs.readFileSync(f).toString('latin1');
  const re = /https?:\/\/([a-zA-Z0-9._-]{4,60})/g;
  let m;
  while ((m = re.exec(s))) hosts.set(m[1], (hosts.get(m[1]) || 0) + 1);
}
const SDK = /adobe|google|gstatic|github|apache|w3\.org|umeng|amap|qcloud|alicdn|alipay|xiaomi|huawei|hicloud|dbankcloud|oppo|vivo|meizu|samsung|netty|slf4j|foundertype|purl|dashif|voicecloud|weixin|weibo|qq\.com|sina|baidu|microsoft|mozilla|oracle|sun\.com|jetbrains|kotlin|react|apache\.org/i;
const biz = [...hosts.keys()].filter(h => !SDK.test(h));
console.log('业务域名(' + biz.length + '):');
biz.sort().forEach(h => console.log('  ' + String(hosts.get(h)).padStart(3) + '  ' + h));
