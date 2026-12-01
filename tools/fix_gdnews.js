const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
// 1) 广东新闻：1013 放到首位（带宽 3.8x，1031 只有 1.18x）
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
CH.forEach(c=>{ if(c[0]!=='广东新闻') return; const l=String(c[5]).split('|').filter(u=>u);
 const a=l.filter(function(u){return /120\.198\.84\.146/.test(u)}); const b=l.filter(function(u){return !/120\.198\.84\.146/.test(u)});
 c[5]=a.concat(b).join('|'); console.log('广东新闻 => '+c[5].replace(/\|/g,'\n   ')); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
// 2) 转码起播判定 30s -> 45s（转码预热常超 30s，误判会来回切源）
n=n.replace("},30000); });","},45000); });");
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('转码超时判定已放宽到45s');