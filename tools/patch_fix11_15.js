const fs=require("fs");
let m=fs.readFileSync("G:/Home PC/NetworkTV/main.js","utf8");
m=m.replace("const tr108 = /183\\.237\\.95\\.108|183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/0011_1/.test(url); // 0011(CCTV-11) 为 1080p50 高码率，直放撑不住，改走限帧转码","const tr108 = /183\\.237\\.95\\.108/.test(url);");
fs.writeFileSync("G:/Home PC/NetworkTV/main.js",m,"utf8");
let t=fs.readFileSync("G:/Home PC/NetworkTV/tv_ui.html","utf8");
t=t.replace("183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/(0003|0005|0006|0008|0011|0013|0014)_1","183\\.239\\.248\\.218:8181\\/tsfile\\/live\\/(0003|0005|0006|0008|0013|0014)_1");
const Q="?key=txiptv&playlive=1&authid=0";
const old11="http://183.237.95.108:9901/tsfile/live/1023_1.m3u8"+Q+"|http://183.239.248.218:8181/tsfile/live/0011_1.m3u8"+Q+"|http://110.72.84.44:808/hls/100/index.m3u8";
if(t.indexOf(old11)<0) console.log("11 锚点未找到"); else { t=t.replace(old11,"http://183.239.248.218:8181/tsfile/live/0011_1.m3u8"+Q); console.log("11 已精简为单源"); }
t=t.replace("'CCTV-15':'tsfile/live/0015_1'","'CCTV-15':'tsfile/live/1026_1'");
fs.writeFileSync("G:/Home PC/NetworkTV/tv_ui.html",t,"utf8");
console.log("done");