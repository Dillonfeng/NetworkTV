const fs=require('fs');
const M='G:\\Home PC\\NetworkTV\\main.js';
let raw=fs.readFileSync(M,'utf8'); const crlf=raw.includes('\r\n'); let m=raw.replace(/\r\n/g,'\n');
const a1="    : tr108\n    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',";
if(!m.includes(a1)){console.log('anchor still missing');process.exit(1);}
if(m.includes("    : offCdn\n    ? ['-c:v'")){console.log('already');process.exit(0);}
const insOff="    : offCdn\n    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',\n       '-pix_fmt', 'yuv420p',\n       '-bf', '2', '-rc-lookahead', '10',\n       '-g', '25', '-keyint_min', '12', '-sc_threshold', '40',\n       '-profile:v', 'high', '-level', '3.1',\n       '-b:v', '2000k', '-maxrate', '2600k', '-bufsize', '3600k']\n";
m=m.replace(a1, insOff+a1);
fs.writeFileSync(M, crlf?m.replace(/\n/g,'\r\n'):m,'utf8');
console.log('main.js 已加 offCdn 重编码分支');