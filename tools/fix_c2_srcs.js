const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
CH.forEach(c=>{ if(c[0]!=='CCTV-2') return; const l=String(c[5]).split('|').filter(u=>u);
 const keep=l.filter(function(u){ return !/222\.169\.85\.8:9901\/tsfile\/live\/0002/.test(u) && !/183\.237\.95\.108.*1014/.test(u) && u.indexOf('cdrmld')<0; });
 const vf=l.filter(function(u){return u.indexOf('cdrmld')>=0});
 c[5]=keep.concat(vf).join('|');
 console.log('CCTV-2 源: '+keep.map(function(u,i){return '#'+(i+1)+' '+u.slice(-30)}).join(' | ')); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');