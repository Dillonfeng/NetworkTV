const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let n=fs.readFileSync(P,'utf8').replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
CH.forEach(function(c,k){ if(/^CCTV/.test(c[0])){ const f=String(c[5]).split('|')[0]; console.log(k+' '+c[0]+' -> '+(f.indexOf('volcfcdn')>=0?f.match(/cdrmld\w+_1/)[0]+' (vF 首位)':'非VFIRST: '+f.slice(0,50))); } });