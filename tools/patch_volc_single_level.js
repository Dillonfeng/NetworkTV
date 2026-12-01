const fs=require('fs'); const P='G:\\Home PC\\NetworkTV\\main.js';
let s=fs.readFileSync(P,'utf8');
const anchor="function rewritePlaylist(text, baseUrl, lineageKey) {";
if(!s.includes(anchor)){console.log('no anchor');process.exit(1);}
if(s.includes('VOLC_MASTER_ONE')){console.log('already');process.exit(0);}
const ins=anchor+"\n  // VOLC_MASTER_ONE 央视官方 CDN 的 master 只保留最高档一路，并补 CODECS（否则 hls.js 探测 SPS 失败）\n  if (/volcfcdn\\.com/.test(baseUrl) && /#EXT-X-STREAM-INF/.test(text)) {\n    var vl = text.split(/\\r?\\n/), vinf = null, vuri = null;\n    for (var vi = 0; vi < vl.length; vi++) {\n      var vt = vl[vi].trim(); if (!vt) continue;\n      if (vt.indexOf('#EXT-X-STREAM-INF') === 0) { vinf = vt; continue; }\n      if (vinf && vt.charAt(0) !== '#') { vuri = vt; break; }\n    }\n    if (vinf && vuri) {\n      var vabs = new URL(vuri, baseUrl).toString();\n      if (!/CODECS=/.test(vinf)) vinf += ',CODECS=\"avc1.64001f,mp4a.40.2\"';\n      return ['#EXTM3U', '#EXT-X-VERSION:3', vinf, proxyPath(vabs)].join('\\r\\n');\n    }\n  }";
s=s.replace(anchor, ins);
fs.writeFileSync(P,s,'utf8'); console.log('ok');