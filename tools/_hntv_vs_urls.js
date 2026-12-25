const fs = require('fs');
const list = JSON.parse(fs.readFileSync('E:/Home PC/NetworkTV/tools/_hntv_kds.json', 'utf8'));
const out = {};
list.forEach((c) => { out[c.name] = (c.video_streams || [])[0]; });
fs.writeFileSync('tools/_hntv_vs_urls.json', JSON.stringify(out, null, 1), 'utf8');
console.log('已写出', Object.keys(out).length);
