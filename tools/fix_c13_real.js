const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const bad=" if(/183\\.237\\.95\\.108:9901\\/tsfile\\/live\\/1025_1/.test(urls[k]))t=9;";
if(n.includes(bad)){ n=n.replace(bad,''); console.log('已移除 1025 降级'); } else console.log('无 1025 降级');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
CH.forEach(c=>{ if(c[0]!=='CCTV-13') return; const l=String(c[5]).split('|').filter(function(x){return x && !/hls\/7\/index/.test(x)}); c[5]=l.join('|'); console.log('CCTV-13 => '+c[5]); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');