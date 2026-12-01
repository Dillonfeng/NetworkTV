const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j)); const names=new Set(CH.map(c=>c[0]));
const U=k=>'http://183.237.95.108:9901/tsfile/live/'+k+'_1.m3u8?key=txiptv&playlive=1&authid=0';
const ADD=[['岭南戏曲','广东','1080p','HD',U(1093)],['广东经济科教','广东','1080p','HD',U(1035)]];
ADD.forEach(a=>{ if(names.has(a[0])){console.log('已存在: '+a[0]);return;} CH.push([a[0],'',a[1],a[2],a[3],a[4]]); console.log('新增: '+a[0]); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8'); console.log('总数='+CH.length);