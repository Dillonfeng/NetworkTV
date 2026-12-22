const fs = require('fs');
const P = 'E:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(P, 'utf8');
const map = { '都市频道': 141, '民生频道': 146, '法治频道': 147, '公共频道': 151, '河南乡村频道': 152, '电视剧频道': 148, '新闻频道': 149, '梨园频道': 154, '文物宝库': 155, '武术频道': 156, '国学频道': 194, '欢腾购物': 150 };
let n = 0;
for (const [name, cid] of Object.entries(map)) {
  const plain = 'hntv?n=' + name;
  const enc = 'hntv?n=' + encodeURIComponent(name);
  for (const k of [plain, enc]) {
    if (s.includes(k)) { s = s.split(k).join('hntv?c=' + cid); n++; }
  }
}
// 河南卫视（百分号编码形式）
const encWS = 'hntv?n=' + encodeURIComponent('河南卫视');
if (s.includes(encWS)) { s = s.split(encWS).join('hntv?c=145'); n++; }
fs.writeFileSync(P, s, 'utf8');
console.log('替换处数', n);
