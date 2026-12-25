const fs = require('fs');
const s = fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_home.html', 'utf8');
console.log('bytes', s.length);
const re = /<a[^>]+href="([^"]+)"[^>]*>([^<]{0,24})<\/a>/g;
let m; const out = [];
while ((m = re.exec(s))) {
  const t = m[2].trim();
  if (/直播|电视|卫视|频道|栏目/.test(t)) out.push(t + ' -> ' + m[1]);
}
console.log([...new Set(out)].slice(0, 40).join('\n'));
const paths = [...new Set((s.match(/href="(\/[a-z0-9]+)/g) || []).map((x) => x.slice(6)))];
console.log('\n顶级路径:', paths.slice(0, 40).join(' '));
