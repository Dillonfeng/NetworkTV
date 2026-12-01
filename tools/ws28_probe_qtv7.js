const fs=require('fs'),path=require('path');
const b=fs.readFileSync(path.join(__dirname,'qtv_seg.ts'));
console.log('size',b.length);
console.log('head',b.slice(0,32).toString('hex'));
console.log('ascii',JSON.stringify(b.slice(0,32).toString('latin1')));
// 统计同步字节 0x47 出现位置
let g=[];for(let i=0;i<Math.min(b.length,2000);i+=1){if(b[i]===0x47)g.push(i);}
console.log('0x47 offsets first 10:',g.slice(0,10));
