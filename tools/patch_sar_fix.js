const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\main.js';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const a=`'-vf', 'setsar=16:15'`, b=`'-vf', 'setsar=16/15'`;
if(n.indexOf(a)<0){ console.log('NO MATCH'); process.exit(1); }
n=n.split(a).join(b);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('sar fixed');