const fs=require('fs');
const SRC='G:\\Home PC\\NetworkTV\\tv_ui.html.bak_20261129_cctvcodec';
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let raw=fs.readFileSync(SRC,'utf8'); const crlf=raw.includes('\r\n'); let n=raw.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j)); let cnt=0, ldn=0;
CH.forEach(c=>{ const l=String(c[5]).split('|').filter(u=>u);
 if(l.some(function(u){return /ldncctvwbcd/.test(u)}) || /ldncctvwbcd/.test(String(c[5])) ) ldn++;
 const keep=l.filter(u=>u.indexOf('cdrmld')<0);
 if(keep.length!==l.length){ c[5]=keep.join('|'); cnt++; } });
console.log('删除官方源频道 '+cnt+'，仍含 ldncctvwbcd 的频道 '+ldn);
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('已从备份恢复');