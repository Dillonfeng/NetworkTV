const fs=require("fs");
let m=fs.readFileSync("G:/Home PC/NetworkTV/main.js","utf8");
const a="const tr108 = /183\\.237\\.95\\.108/.test(url);";
if(m.indexOf(a)<0){ console.log("main锚点未找到"); process.exit(1); }
m=m.replace(a,"const tr108 = /183\\.237\\.95\\.108|183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/0011_1/.test(url); // 0011(CCTV-11) 为 1080p50 高码率，直放撑不住，改走限帧转码");
fs.writeFileSync("G:/Home PC/NetworkTV/main.js",m,"utf8");
let t=fs.readFileSync("G:/Home PC/NetworkTV/tv_ui.html","utf8");
const b="183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/(0003|0005|0006|0008|0013|0014)_1";
if(t.indexOf(b)<0){ console.log("ui锚点未找到"); process.exit(1); }
t=t.replace(b,"183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/(0003|0005|0006|0008|0011|0013|0014)_1");
fs.writeFileSync("G:/Home PC/NetworkTV/tv_ui.html",t,"utf8");
console.log("ok");