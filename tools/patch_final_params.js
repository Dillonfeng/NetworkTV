const fs=require('fs');
let P='G:\\Home PC\\NetworkTV\\main.js';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
n=n.replace("'-preset', 'medium', '-tune', 'film',","'-preset', 'veryfast', '-tune', 'film',");
n=n.replace("'-bf', '3', '-rc-lookahead', '40',","'-bf', '2', '-rc-lookahead', '10',");
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('main.js params ok');
// 清掉 CCTV-2 里解不出的 108 节点源，避免首播 26 秒黑屏
P='G:\\Home PC\\NetworkTV\\tv_ui.html';
h=fs.readFileSync(P,'utf8'); const c2=h.includes('\r\n'); n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const s=n.indexOf('[',i); let d=0,j=s,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(s,j));
let hit=0;
CH.forEach(function(c){ if(c[0]!=='CCTV-2')return; const u=String(c[5]).split('|').filter(function(x){ if(x.indexOf('183.237.95.108')>=0){hit++;return false;} return !!x; }); c[5]=u.join('|'); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, c2?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('CCTV-2 移除 108 源 '+hit+' 条');