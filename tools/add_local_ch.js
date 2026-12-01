const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const st=n.indexOf('[',i); let d=0,j=st,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(st,j));
const names=new Set(CH.map(c=>c[0]));
const H=k=>['http://110.72.84.44:808/hls/'+k+'/index.m3u8','http://110.72.84.64:808/hls/'+k+'/index.m3u8'].join('|');
const ADD=[
 ['贵港新闻综合','广西','1080p','HD',H(7)],
 ['平南综合频道','广西','576p','SD',H(6)],
 ['广西公共','广西','1080p','HD',H(202)],
 ['广西新闻','广西','1080p','HD',H(206)],
 ['广西综艺','广西','1080p','HD',H(334)],
 ['农林卫视','其他','576p','SD',H(18)],
 ['中国教育1','其他','576p','SD',H(129)],
 ['卡酷动漫','少儿','576p','SD',H(138)],
 ['广东影视','广东','576p','SD',H(59)],
];
ADD.forEach(a=>{ if(names.has(a[0])){console.log('已存在跳过: '+a[0]);return;} CH.push([a[0],'',a[1],a[2],a[3],a[4]]); console.log('新增: '+a[0]+' '+a[1]+' '+a[2]); });
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('总数='+CH.length);