const fs=require('fs'),path=require('path');
const t=fs.readFileSync(path.join(__dirname,'qtv_chunk5.js'),'utf8');
const anchor=t.indexOf('_decryptOttData');
// 向上找最近的 webpack 模块头 function(e,t,r){ 与 var 绑定
const head=t.lastIndexOf('function(e,t,r){',anchor);
console.log('module head @',head);
console.log(t.slice(head,head+700).replace(/\s+/g,' '));
// 找该类内 p= 绑定：在 head..anchor 间找 'p=a(r(' 或 'p=a('
const seg=t.slice(head,anchor);
for(const m of seg.matchAll(/([a-zA-Z])=a\(r\((\d+)\)/g)){
  console.log('bind',m[1],'=r(',m[2]+')');
}
