const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
const a=t.indexOf('_decryptOttData');
console.log('anchor',a,'len',t.length);
console.log('--- before 400 ---');
console.log(t.slice(a-400,a).replace(/\s+/g,' '));
console.log('--- after 1600 ---');
console.log(t.slice(a,a+1600).replace(/\s+/g,' '));
// 找该函数前后模块签名
const sig=/(\d+):function\(/g;let m,near=[];
while((m=sig.exec(t))){if(Math.abs(m.index-a)<20000)near.push([m[1],m.index]);}
console.log('near modules',JSON.stringify(near));
