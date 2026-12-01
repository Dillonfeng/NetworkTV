const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const old='110\\.72\\.84\\.(44|64):808\\/hls\\/(3|6|8|';
if(!n.includes(old)){console.log('锚点未找到');process.exit(1);}
n=n.replace(old,'110\\.72\\.84\\.(44|64):808\\/hls\\/(3|6|7|8|');
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8'); console.log('patched');