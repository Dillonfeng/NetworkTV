const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
// 1) 去掉 volcfcdn 置顶
n=n.replace(" if(/volcfcdn\\.com/.test(urls[k]))t=0;","");
// 2) TR_HOSTS 去掉 ldocctvwbcd
n=n.replace('var TR_HOSTS=["ldncctvwbcd","ldocctvwbcd",','var TR_HOSTS=["ldncctvwbcd",');
// 3) 所有频道把 cdrmld 源移到末位
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j)); let mv=0;
CH.forEach(c=>{ const l=String(c[5]).split('|').filter(u=>u); const vf=l.filter(u=>u.indexOf('cdrmld')>=0); if(!vf.length) return;
 const rest=l.filter(u=>u.indexOf('cdrmld')<0); c[5]=rest.concat(vf).join('|'); mv++; });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('回滚完成：'+mv+' 个频道官方源移末位');