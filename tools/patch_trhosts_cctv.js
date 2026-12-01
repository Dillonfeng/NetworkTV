const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let s=h.replace(/\r\n/g,'\n');
const before='var TR_HOSTS=["ldncctvwbcd","ldocctvwbcd",';
if(!s.includes(before)){console.log('NO MATCH');process.exit(1);}
s=s.replace(before,'var TR_HOSTS=["ldncctvwbcd",');
fs.writeFileSync(P, crlf?s.replace(/\n/g,'\r\n'):s,'utf8'); console.log('removed ldocctvwbcd from TR_HOSTS');