const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
CH.forEach(c=>{
 if(c[0]==='CCTV-2'){
   let l=String(c[5]).split('|').filter(u=>u && !/183\.237\.95\.108.*1014/.test(u) && !/222\.169\.85\.8.*0002/.test(u));
   c[5]=l.join('|'); console.log('CCTV-2 => '+l.map(function(u,k){return '#'+(k+1)+' '+u.slice(-34)}).join(' | '));
 }
 if(c[0]==='CCTV-17'){
   let l=String(c[5]).split('|').filter(u=>u);
   console.log('CCTV-17 原: '+l.map(function(u,k){return '#'+(k+1)+' '+u.slice(0,44)}).join(' | '));
   const ok=l.filter(function(u){return !/183\.237\.95\.108/.test(u)});
   const pref=ok.filter(function(u){return /74\.91\.26\.218/.test(u)});
   const rest=ok.filter(function(u){return !/74\.91\.26\.218/.test(u)});
   c[5]=pref.concat(rest).join('|'); console.log('CCTV-17 新: '+c[5].split('|').map(function(u,k){return '#'+(k+1)+' '+u.slice(0,44)}).join(' | '));
 }
});
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');