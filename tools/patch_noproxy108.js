const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\main.js';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const a="const viaProxy = /183\\.237\\.95\\.108|183\\.239\\.248\\.218|218\\.13\\.138\\.139/.test(url);";
const b="// 108 节点走本机 proxy 会把 m3u8 弄坏（##EXT-X-VERSION / End of file 循环），ffmpeg 直连反而稳\n  const viaProxy = /183\\.239\\.248\\.218|218\\.13\\.138\\.139/.test(url);";
if(n.indexOf(a)<0){console.log('NO MATCH');process.exit(1);}
n=n.replace(a,b);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('ok');