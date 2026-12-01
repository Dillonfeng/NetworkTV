const fs=require("fs");
const base="E:/Home PC/NetworkTV/";
let m=fs.readFileSync(base+"main.js","utf8");
const a="const tr108 = /183\\.237\\.95\\.108/.test(url);";
if(m.indexOf(a)<0){console.log("main锚点缺失");process.exit(1);}
m=m.replace(a,"const tr108 = /183\\.237\\.95\\.108|183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/0011_1/.test(url); // 0011(CCTV-11) 1080p50 软解只有 8-18fps，改走限帧 25 转码");
fs.writeFileSync(base+"main.js",m,"utf8");
let t=fs.readFileSync(base+"tv_ui.html","utf8");
const b="183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/(0003|0005|0006|0008|0013|0014)_1";
if(t.indexOf(b)<0){console.log("ui锚点缺失");process.exit(1);}
t=t.replace(b,"183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/(0003|0005|0006|0008|0011|0013|0014)_1");
const c="    var _h=hls;setTimeout(function(){ if(!_h||hls!==_h)return; if(video.videoWidth>0)return;\r\n      markBadSrc(trOrig); console.log('[slow] 转码30s仍无画面 → 换源'); if(tryNextSrc('trblack'))return; },30000);";
if(t.indexOf(c)<0){console.log("宽限锚点缺失");process.exit(1);}
const d="    var _h=hls;var _trWait=/183\\.239\\.248\\.218|183\\.237\\.95\\.108/.test(url)?60000:30000;setTimeout(function(){ if(!_h||hls!==_h)return; if(video.videoWidth>0)return;\r\n      markBadSrc(trOrig); console.log('[slow] 转码'+Math.round(_trWait/1000)+'s仍无画面 → 换源'); if(tryNextSrc('trblack'))return; },_trWait);";
t=t.replace(c,d);
fs.writeFileSync(base+"tv_ui.html",t,"utf8");
console.log("patched");