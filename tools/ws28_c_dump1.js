const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
// 找 _decryptOttData 定义起点
const i=t.indexOf('_decryptOttData');
console.log('--- _decryptOttData ctx ---');
console.log(t.slice(i-400,i+1400).replace(/\s+/g,' '));
