const fs=require("fs");
const p="G:/Home PC/NetworkTV/main.js";
let m=fs.readFileSync(p,"utf8");
const a="    : tr108\r\n    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',\r\n       '-pix_fmt', 'yuv420p',";
if(m.indexOf(a)<0){ console.log("锚点未找到"); process.exit(1); }
const b="    : tr108\r\n    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'film',\r\n       '-pix_fmt', 'yuv420p', '-r', '25',";
m=m.replace(a,b);
fs.writeFileSync(p,m,"utf8");
console.log("ok");