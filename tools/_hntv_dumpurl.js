const fs = require('fs');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
const u = list.find((c) => c.name === '都市频道').streams[0];
fs.writeFileSync('tools/_hntv_url.txt', u, 'utf8');
console.log(u);
