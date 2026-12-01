const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
CH.forEach(c=>{ if(c[0]!=='CCTV-1') return; const l=String(c[5]).split('|').filter(u=>u);
 console.log('原顺序: '+l.map(function(u,i){return '#'+(i+1)+' '+u.slice(-38)}).join(' | '));
 const want=l.filter(function(u){return /110\.72\.84\.(44|64):808\/hls\/54\//.test(u)});
 const rest=l.filter(function(u){return !/110\.72\.84\.(44|64):808\/hls\/54\//.test(u)});
 c[5]=want.concat(rest).join('|'); console.log('新首位: '+(want[0]||'未找到')); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');