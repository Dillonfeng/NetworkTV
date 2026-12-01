const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\main.js';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const old=`  const vArgs = mpeg2Host\n    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency',\n       '-pix_fmt', 'yuv420p',\n       '-g', '25', '-profile:v', 'main', '-level', '3.1',\n       '-b:v', '2000k', '-maxrate', '2400k', '-bufsize', '3600k']`;
const neu=`  // MPEG-2 标清源：锁死原 SAR（16:15 = 4:3），不 scale、不拉伸，画幅一律不动。\n  // zerolatency 强制关闭 B 帧和 lookahead，场景切换处码率分配跟不上 -> 局部块。\n  // 改 film 调优 + 3 帧 B + lookahead，GOP 压到 12 帧，切换瞬间不再糊。\n  const vArgs = mpeg2Host\n    ? ['-c:v', 'libx264', '-preset', 'medium', '-tune', 'film',\n       '-pix_fmt', 'yuv420p',\n       '-vf', 'setsar=16:15',\n       '-bf', '3', '-rc-lookahead', '40',\n       '-g', '12', '-keyint_min', '12', '-sc_threshold', '40',\n       '-profile:v', 'main', '-level', '3.1',\n       '-b:v', '2600k', '-maxrate', '3400k', '-bufsize', '4000k']`;
if(n.indexOf(old)<0){ console.log('NO MATCH'); process.exit(1); }
n=n.replace(old,neu);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('patched');