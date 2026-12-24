const fs = require('fs');
const s = fs.readFileSync('tools/_kds.js', 'utf8');
const grab = (re) => { const set = new Set(); let m; while ((m = re.exec(s))) set.add(m[0]); return [...set]; };
console.log('== getAuth 相关');
console.log(grab(/getAuth[\w\/?=&.-]{0,50}/g).slice(0, 30).join('\n'));
console.log('== class 路径');
console.log(grab(/class\/[\w\/-]{0,40}/g).slice(0, 40).join('\n'));
console.log('== 接口域名');
console.log(grab(/https?:\/\/[\w.-]+\.(?:hntv\.tv|hndt\.com|xsrm\.cn)/g).slice(0, 20).join('\n'));
