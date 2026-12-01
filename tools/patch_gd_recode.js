const fs=require('fs');
let m=fs.readFileSync('E:/Home PC/NetworkTV/main.js','utf8');
const a="const tr108 = /183\\.237\\.95\\.108|183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/0011_1/.test(url);";
const b="const tr108 = /183\\.237\\.95\\.108|183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/0011_1|120\\.198\\.84\\.146/.test(url);";
if(!m.includes(a))throw new Error('miss');
m=m.replace(a,b);
fs.writeFileSync('E:/Home PC/NetworkTV/main.js',m);
console.log('PATCH OK');
