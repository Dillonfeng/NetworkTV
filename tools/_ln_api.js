// 提取北斗融媒核心域名的完整接口路径
const fs = require('fs'), path = require('path');
const OUT = process.argv[2];
function walk(d, acc) { acc = acc || []; for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p, acc); else acc.push(p) } return acc }
const files = walk(OUT).filter(f => fs.statSync(f).size < 60 * 1024 * 1024);
const KW = ['lnbdy.bdy.lnyun.com.cn', 'bdrm.bdy.lnyun.com.cn'];
const urls = new Set(), ctxs = [];
for (const f of files) {
  let s; try { s = fs.readFileSync(f).toString('latin1') } catch (e) { continue }
  for (const k of KW) {
    let i = s.indexOf(k), c = 0;
    while (i >= 0 && c < 40) {
      const after = s.slice(i + k.length, i + k.length + 90);
      const path = (after.match(/^[/][a-zA-Z0-9._\-/?=&%]{1,80}/) || [''])[0];
      const proto = s.slice(Math.max(0, i - 9), i).includes('https') ? 'https' : 'http';
      if (path) urls.add(proto + '://' + k + path);
      else urls.add(proto + '://' + k + '/');
      i = s.indexOf(k, i + 1); c++;
    }
  }
}
console.log('=== 完整接口地址(' + urls.size + ') ===');
[...urls].slice(0, 45).forEach(u => console.log('  ', u));
// 找直播相关的字符串常量
console.log('\n=== 直播相关常量 ===');
const kw2 = ['getLiveList', 'liveList', 'live_channel', 'tvList', 'getTvList', 'channelList', 'liveTv', 'tvLive'];
const found = new Set();
for (const f of files) {
  let s; try { s = fs.readFileSync(f).toString('latin1') } catch (e) { continue }
  for (const k of kw2) {
    let i = s.indexOf(k), c = 0;
    while (i >= 0 && c < 3) {
      const seg = s.slice(Math.max(0, i - 60), i + 90).replace(/[^\x20-\x7e]/g, ' ').replace(/\s+/g, ' ').trim();
      if (seg.length > 15) found.add('[' + k + '] ' + seg.slice(0, 140));
      i = s.indexOf(k, i + 1); c++;
    }
  }
}
[...found].slice(0, 20).forEach(x => console.log('  ', x));
