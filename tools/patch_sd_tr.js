const fs=require('fs');
// 1) 前端：qilu 接口走转码通道
const U='G:/Home PC/NetworkTV/tv_ui.html';
let u=fs.readFileSync(U,'utf8');
const a='||/110\\.72\\.84\\.(44|64):808\\/hls\\/(';
const b='||/1\\.94\\.31\\.214\\/php\\/qilu\\.php|110\\.72\\.84\\.(44|64):808\\/hls\\/(';
if(u.indexOf(b)>=0){ console.log('前端已改'); }
else if(u.indexOf(a)>=0){ u=u.replace(a,b); fs.writeFileSync(U,u,'utf8'); console.log('前端已改'); }
else { console.log('前端锚点未找到'); }
// 2) main.js：qilu 源探测窗口放大到 2M
const M='G:/Home PC/NetworkTV/main.js';
let m=fs.readFileSync(M,'utf8');
const o1="(hevcHost || offCdn || mpeg2Host || trSmoothHost || tr108) ? '2M'";
const n1="(hevcHost || offCdn || mpeg2Host || trSmoothHost || tr108 || /1\\.94\\.31\\.214/.test(url)) ? '2M'";
let cnt=0;
while(m.indexOf(o1)>=0){ m=m.replace(o1,n1); cnt++; }
fs.writeFileSync(M,m,'utf8');
console.log('main.js 替换 '+cnt+' 处');