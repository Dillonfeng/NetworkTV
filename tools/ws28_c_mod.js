const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
const anchor=t.indexOf('_decryptOttData');
// 回溯最近的模块边界  数字:function(e,t,r){
const re=/(\d+):function\(e,t,r\)\{/g;let m,last=null;
while((m=re.exec(t))){if(m.index<anchor)last=m;else break;}
console.log('module',last[1],'@',last.index);
const head=t.slice(last.index,anchor);
// 提取 var x=a(r(NNN)) 绑定
for(const b of head.matchAll(/([a-zA-Z$]+)=a\(r\((\d+)\)/g)) console.log(' bind',b[1],'->',b[2]);
// 也找 ,r(NNN) 形式
console.log('--- head 600 ---');
console.log(head.slice(0,600).replace(/\s+/g,' '));
