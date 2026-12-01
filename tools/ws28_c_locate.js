const fs=require('fs'),path=require('path');
const ws=__dirname;
const t=fs.readFileSync(path.join(ws,'qtv_chunk5.js'),'utf8');
const anchor=t.indexOf('_decryptOttData');
console.log('anchor',anchor);
// 模块边界: ,数字:function(e,t,r){
const re=/(\d+):function\(e,t,r\)\{/g;let m,last=null;
while((m=re.exec(t))){if(m.index<anchor)last=m;else break;}
console.log('module',last[1],'@',last.index);
// 找模块结束: 下一个 ,数字:function 或 ])
let endRe=/,\d+:function\(e,t,r\)\{/g;endRe.lastIndex=last.index+1;
const em=endRe.exec(t);
const end=em?em.index:t.length;
const mod=t.slice(last.index,Math.min(end,last.index+12000));
fs.writeFileSync(path.join(ws,'c_mod_decrypt.js'),mod);
console.log('mod len',mod.length,'end',end);
// 依赖绑定
for(const b of mod.matchAll(/([a-zA-Z$][\w$]*)=a\(r\((\d+)\)/g)) console.log('bind',b[1],'->',b[2]);
// 打印 decryptOttData 函数体前后 1500
const di=mod.indexOf('_decryptOttData');
console.log('--- body ---');
console.log(mod.slice(Math.max(0,di-200),di+1800).replace(/\s+/g,' '));
