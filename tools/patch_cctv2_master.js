const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
CH.forEach(c=>{ if(c[0]!=='CCTV-2') return; const l=String(c[5]).split('|').filter(u=>u);
 const vf=l.filter(u=>u.indexOf('volcfcdn.com')>=0)[0];
 if(!vf){ console.log('no vf'); return; }
 const key=(vf.match(/cdrmld(\w+)_1/)||[])[1];
 const master='https://ldocctvwbcdbyte.volcfcdn.com/ldocctvwbcd/cdrmld'+key+'_1/index.m3u8?b=200-2100';
 const rest=l.filter(u=>u.indexOf('volcfcdn.com')<0);
 c[5]=[master].concat(rest).join('|'); console.log('CCTV-2 首位='+master);
});
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');