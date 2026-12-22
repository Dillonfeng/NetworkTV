const fs = require('fs');
const P = 'E:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(P, 'utf8');
if (!s.includes("'河南卫视':'600002525',")) { console.log('已无该映射'); process.exit(0); }
s = s.replace("'河南卫视':'600002525',", "");
fs.writeFileSync(P, s, 'utf8');
console.log('已从 OFF_YSP 移除河南卫视');
