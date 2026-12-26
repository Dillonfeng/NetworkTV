// 通用：扫解包产物里的域名与直播接口  用法: node tools/_apk_domains.js <解包目录>
const fs = require('fs'), path = require('path');
const OUT = process.argv[2];
function walk(d, acc) { acc = acc || []; for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p, acc); else acc.push(p) } return acc }
const files = walk(OUT).filter(f => fs.statSync(f).size < 60 * 1024 * 1024);
const hosts = new Map(), liveUrls = new Set(), apiPaths = new Set();
for (const f of files) {
  let s; try { s = fs.readFileSync(f).toString('latin1') } catch (e) { continue }
  let m;
  const re = /https?:\/\/([a-zA-Z0-9._-]{4,60})(\/[a-zA-Z0-9._\-/?=&%]{0,80})?/g;
  while ((m = re.exec(s))) {
    const h = m[1];
    if (/^(fonts|schemas|www\.w3|xmlpull|apache|github|google|gstatic|alipay|umeng|qq\.com|weixin|weibo|xiaomi|huawei|oppo|vivo|meizu|samsung)/i.test(h)) continue;
    hosts.set(h, (hosts.get(h) || 0) + 1);
    const full = m[0];
    if (/live|m3u8|\/tv|zhibo|channel|playurl|pull/i.test(full)) liveUrls.add(full);
  }
  const re2 = /["'](\/[a-zA-Z0-9_/-]{3,60}(?:live|channel|tvList|playUrl|getLive|zhibo)[a-zA-Z0-9_/-]{0,40})["']/gi;
  while ((m = re2.exec(s))) apiPaths.add(m[1]);
}
console.log('=== 域名 Top30 ===');
[...hosts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([h, c]) => console.log(String(c).padStart(5), h));
console.log('\n=== 直播/播放相关 URL(前25) ===');
[...liveUrls].slice(0, 25).forEach(u => console.log('  ', u.slice(0, 130)));
console.log('\n=== 接口路径(前25) ===');
[...apiPaths].slice(0, 25).forEach(u => console.log('  ', u));
