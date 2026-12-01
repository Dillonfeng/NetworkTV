const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
const BAD=['cctv1','cctv5','cctv5plus','cctv13','cctv16'];
let moved=0;
CH.forEach(c=>{ const l=String(c[5]).split('|').filter(u=>u); const vf=l.filter(u=>u.indexOf('cdrmld')>=0); if(!vf.length) return;
 const key=(vf[0].match(/cdrmld(\w+)_1/)||[])[1]; if(BAD.indexOf(key)<0) return;
 const rest=l.filter(u=>u.indexOf('cdrmld')<0); c[5]=rest.concat(vf).join('|'); moved++; });
console.log('撤下 '+moved+' 个 404 频道');
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');