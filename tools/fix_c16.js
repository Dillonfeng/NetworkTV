const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
CH.forEach(c=>{ if(c[0]!=='CCTV-16') return; const l=String(c[5]).split('|').filter(u=>u);
 console.log('CCTV-16 原: '+l.map(function(u,k){return '#'+(k+1)+' '+u}).join(' | '));
 const add=['http://110.72.84.44:808/hls/10/index.m3u8','http://110.72.84.64:808/hls/10/index.m3u8'];
 const rest=l.filter(function(u){return !/hls\/10\/index/.test(u)});
 c[5]=add.concat(rest).join('|'); console.log('新: '+c[5]); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');