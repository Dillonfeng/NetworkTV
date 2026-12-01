const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const old="if(/120\\.198\\.84\\.146/.test(urls[k]))t=0;";
const neu=old+" if(/183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/0004_1/.test(urls[k]))t=9;";
if(!n.includes(old)){console.log('锚点未找到');process.exit(1);}
n=n.replace(old,neu);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8'); console.log('patched');