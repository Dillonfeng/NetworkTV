const fs=require("fs");
let m=fs.readFileSync("G:/Home PC/NetworkTV/main.js","utf8");
const a="const tr108 = /183\\.237\\.95\\.108/.test(url);";
m=m.replace(a,"const tr108 = /183\\.237\\.95\\.108|183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/0011_1/.test(url); // 0011(CCTV-11) 为 1080p50，软解只能出 8-9fps，改走限帧 25 转码");
fs.writeFileSync("G:/Home PC/NetworkTV/main.js",m,"utf8");
let t=fs.readFileSync("G:/Home PC/NetworkTV/tv_ui.html","utf8");
t=t.replace("183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/(0003|0005|0006|0008|0013|0014)_1","183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/(0003|0005|0006|0008|0011|0013|0014)_1");
fs.writeFileSync("G:/Home PC/NetworkTV/tv_ui.html",t,"utf8");
console.log("ok");