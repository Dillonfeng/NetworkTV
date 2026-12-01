const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const anchor="if(/183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/0004_1/.test(urls[k]))t=9;";
if(!n.includes(anchor)){console.log('锚点缺失');process.exit(1);}
if(n.includes('1025_1/.test(urls[k]))t=9;')){console.log('已存在');process.exit(0);}
const neu=anchor+" if(/183\\.237\\.95\\.108:9901\\/tsfile\\/live\\/1025_1/.test(urls[k]))t=9;";
n=n.replace(anchor,neu);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8'); console.log('patched');