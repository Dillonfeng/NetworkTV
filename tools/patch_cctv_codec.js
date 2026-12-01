const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\main.js';
let s=fs.readFileSync(P,'utf8');
const anchor="    if (t.startsWith('#')) {";
if(!s.includes(anchor)){ console.log('anchor missing'); process.exit(1); }
const ins="    if (t.startsWith('#EXT-X-STREAM-INF:') && !/CODECS=/.test(t) && /volcfcdn\\.com/.test(baseUrl)) {\n      out.push(t + ',CODECS=\"avc1.64001f,mp4a.40.2\"');\n      continue;\n    }\n";
if(s.includes('EXT-X-STREAM-INF:') && s.includes('avc1.64001f')){ console.log('already patched'); process.exit(0); }
s=s.replace(anchor, ins+anchor);
fs.writeFileSync(P,s,'utf8');
console.log('ok');