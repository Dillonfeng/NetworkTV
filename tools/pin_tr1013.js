const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let s=h.replace(/\r\n/g,'\n');
const a="if(isBadSrc(urls[k]))t=9;";
if(!s.includes(a)){console.log('no anchor');process.exit(1);}
if(s.includes('120\\.198\\.84\\.146')){console.log('already');process.exit(0);}
s=s.replace(a, a+" if(/120\\.198\\.84\\.146/.test(urls[k]))t=0;");
fs.writeFileSync(P, crlf?s.replace(/\n/g,'\r\n'):s,'utf8'); console.log('1013 置顶已加');