const fs=require('fs');
// 1) main.js：MPEG-2 转码质量与音频
const M='G:\\Home PC\\NetworkTV\\main.js';
let m=fs.readFileSync(M,'utf8'); const mc=m.includes('\r\n'); if(mc) m=m.replace(/\r\n/g,'\n');
function repM(a,b,tag){ if(m.indexOf(a)<0){console.log('MISS '+tag);return;} m=m.replace(a,b); console.log('OK '+tag); }
repM(`       '-g', '25', '-profile:v', 'main', '-level', '3.0',
       '-b:v', '1200k', '-maxrate', '1500k', '-bufsize', '2400k']`,
`       '-g', '25', '-profile:v', 'main', '-level', '3.1',
       '-b:v', '2000k', '-maxrate', '2400k', '-bufsize', '3600k']`,'mp2bitrate');
repM(`    ? ['-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency',
       '-pix_fmt', 'yuv420p',
       '-g', '25', '-profile:v', 'main', '-level', '3.1',`,
`    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency',
       '-pix_fmt', 'yuv420p',
       '-g', '25', '-profile:v', 'main', '-level', '3.1',`,'mp2preset');
repM(`      ...(aCopy ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2']),`,
`      ...(aCopy ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', '-af', 'aresample=async=1:first_pts=0']),`,'audioAsync');
fs.writeFileSync(M, mc?m.replace(/\n/g,'\r\n'):m,'utf8');

// 2) CH：CCTV-13 改用 110.72/hls/7（h264 1920x1080）
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
const i=n.indexOf('var CH=['); const s=n.indexOf('[',i); let d=0,j=s,inStr=false,q='';
for(;j<n.length;j++){const c=n[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(n.slice(s,j));
const c13=CH.find(function(c){return c[0]==='CCTV-13';});
const base=String(c13[5]).split('|').filter(function(u){return u.indexOf('183.237.95.108')<0 && u.indexOf('183.239.248.218:8181/tsfile/live/0013')<0;});
c13[5]=['http://110.72.84.44:808/hls/7/index.m3u8','http://110.72.84.64:808/hls/7/index.m3u8'].concat(base).join('|');
const txt='['+CH.map(function(c){ return '[\n  '+c.map(function(x){return JSON.stringify(String(x));}).join(',\n  ')+'\n ]'; }).join(',\n')+']';
n=n.slice(0,i)+'var CH='+txt+n.slice(j);
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');
console.log('CCTV-13: '+c13[5]);