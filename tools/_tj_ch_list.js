// 从 tv_ui.html 提取 CH 中所有天津条目
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'tv_ui.html'), 'utf8');
// CH 形如 [["名称","","天津","SD","720x576","url"], ...]
const re = /\[\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"天津"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\]/g;
let m, n = 0;
while ((m = re.exec(html))) {
  n++;
  console.log(n + '.', m[1], '|', m[3], m[4], '|', m[5]);
}
if (!n) {
  console.log('未匹配到，尝试宽松匹配...');
  const re2 = /"天津"[^\]]{0,400}/g;
  while ((m = re2.exec(html))) console.log('  CTX:', m[0].replace(/\s+/g, ' ').slice(0, 260));
}
console.log('天津条目数', n);
