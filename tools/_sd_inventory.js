const fs = require('fs');
const s = fs.readFileSync('E:/Home PC/NetworkTV/tv_ui.html', 'utf8');
const m = s.match(/var CH=\[[\s\S]*?\n\];/)[0];
const rows = [...m.matchAll(/\[\s*\r?\n\s*"([^"]*)",\s*\r?\n\s*"([^"]*)",\s*\r?\n\s*"山东"/g)].map((x) => x[1]);
console.log('山东条目数', rows.length);
// 省级：不含地市/县名的粗筛
const cities = ['济南','青岛','淄博','枣庄','东营','烟台','潍坊','济宁','泰安','威海','日照','临沂','德州','聊城','滨州','菏泽','莱芜'];
const prov = rows.filter((n) => !cities.some((c) => n.includes(c)));
console.log('疑似省级(' + prov.length + '):');
console.log(prov.join(' / '));
