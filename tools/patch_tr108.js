const fs=require('fs');
let P='G:\\Home PC\\NetworkTV\\main.js';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
// 108 节点分片起点缺 SPS/PPS：-c:v copy 出来的片子 hls.js 解不出（只有声音没画面）。
// 必须走重编码通道，由 x264 重新生成标准参数集。
const anchor="  const vArgs = mpeg2Host";
const ins="  const tr108 = /183\\.237\\.95\\.108/.test(url);\n"+anchor;
if(n.indexOf(anchor)<0){console.log('NO ANCHOR');process.exit(1);}
n=n.replace(anchor,ins);
const oldEnd="       '-b:v', '2600k', '-maxrate', '3400k', '-bufsize', '4000k']\n    : hevcHost";
const newEnd="       '-b:v', '2600k', '-maxrate', '3400k', '-bufsize', '4000k']\n    : tr108\n    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',\n       '-pix_fmt', 'yuv420p',\n       '-bf', '2', '-rc-lookahead', '10',\n       '-g', '25', '-keyint_min', '12', '-sc_threshold', '40',\n       '-profile:v', 'high', '-level', '4.2',\n       '-b:v', '2800k', '-maxrate', '3400k', '-bufsize', '4200k']\n    : hevcHost";
if(n.indexOf(oldEnd)<0){console.log('NO END');process.exit(1);}
n=n.replace(oldEnd,newEnd);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('tr108 ok');
P='G:\\Home PC\\NetworkTV\\tv_ui.html';
h=fs.readFileSync(P,'utf8'); const c2=h.includes('\r\n'); n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const s=n.indexOf('[',i); let d=0,j=s,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(s,j));
function front(name,url){ const it=CH.filter(c=>c[0]===name); if(!it.length){console.log('缺 '+name);return;} it.forEach(c=>{const l=String(c[5]).split('|').filter(u=>u&&u!==url); c[5]=[url].concat(l).join('|');}); console.log(name+' <- '+url.slice(0,46)); }
const U=n=>'http://183.237.95.108:9901/tsfile/live/'+n+'_1.m3u8?key=txiptv&playlive=1&authid=0';
front('CCTV-2',U(1014));
front('广东新闻',U(1031));
front('广东珠江',U(1030));
front('广东体育',U(1033));
front('CCTV-13',U(1025));
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, c2?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('CH ok');