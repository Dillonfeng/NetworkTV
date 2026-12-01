const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\main.js';
let n=fs.readFileSync(P,'utf8');
const a="(hevcHost || offCdn || mpeg2Host || trSmoothHost) ? '2M'";
const b="(hevcHost || offCdn || mpeg2Host || trSmoothHost || tr108) ? '2M'";
let cnt=0;
while(n.indexOf(a)>=0){ n=n.replace(a,b); cnt++; }
fs.writeFileSync(P,n,'utf8');
console.log('替换 '+cnt+' 处');