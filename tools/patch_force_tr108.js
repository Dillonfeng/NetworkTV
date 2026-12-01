const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const old=" if(needTranscode(src)){console.log('[play] -> transcode');S.trMode=true;startTranscode(src);";
const neu=" // 108 节点分片起点缺 SPS/PPS，hls.js 直连只能出声音，必须走重编码\n if(/183\\.237\\.95\\.108/.test(String(src))||needTranscode(src)){console.log('[play] -> transcode');S.trMode=true;startTranscode(src);";
if(n.indexOf(old)<0){console.log('NO MATCH');process.exit(1);}
n=n.replace(old,neu);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('force tr108 front ok');