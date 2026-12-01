const fs=require('fs');
// 1) main.js 加重编码分支
const M='G:\\Home PC\\NetworkTV\\main.js';
let m=fs.readFileSync(M,'utf8');
const a1="    : tr108\n    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',";
if(!m.includes(a1)){console.log('main anchor missing');process.exit(1);}
if(!m.includes("'-sc_threshold', '40',\n       '-profile:v', 'high', '-level', '3.1'")){
  const insOff="    : offCdn\n    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',\n       '-pix_fmt', 'yuv420p',\n       '-bf', '2', '-rc-lookahead', '10',\n       '-g', '25', '-keyint_min', '12', '-sc_threshold', '40',\n       '-profile:v', 'high', '-level', '3.1',\n       '-b:v', '2000k', '-maxrate', '2600k', '-bufsize', '3600k']\n";
  m=m.replace(a1, insOff+a1);
  fs.writeFileSync(M,m,'utf8'); console.log('main.js 加 offCdn 重编码分支');
} else { console.log('已存在'); }
// 2) tv_ui 把 ldocctvwbcd 加回 TR_HOSTS
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let s=h.replace(/\r\n/g,'\n');
const b='var TR_HOSTS=["ldncctvwbcd",';
if(s.includes(b) && !s.includes('"ldncctvwbcd","ldocctvwbcd"')){
  s=s.replace(b,'var TR_HOSTS=["ldncctvwbcd","ldocctvwbcd",');
  fs.writeFileSync(P, crlf?s.replace(/\n/g,'\r\n'):s,'utf8'); console.log('TR_HOSTS 加回 ldocctvwbcd');
} else { console.log('ui 已存在或未匹配'); }