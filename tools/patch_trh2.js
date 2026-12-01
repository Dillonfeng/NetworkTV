const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let s=h.replace(/\r\n/g,'\n');
const b='var TR_HOSTS=["ldncctvwbcd",';
if(!s.includes(b)){console.log('no anchor');process.exit(1);}
s=s.replace(b,'var TR_HOSTS=["ldncctvwbcd","ldocctvwbcd",');
fs.writeFileSync(P, crlf?s.replace(/\n/g,'\r\n'):s,'utf8'); console.log('TR_HOSTS ok');