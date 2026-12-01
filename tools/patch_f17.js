const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
const head="http://110.72.84.44:808/hls/98/index.m3u8|http://110.72.84.64:808/hls/98/index.m3u8|";
const q="http://183.237.95.108:9901/tsfile/live/1028_1.m3u8?key=txiptv&playlive=1&authid=0";
if(t.indexOf(head)>=0){ t=t.replace(head, q+"|"+head); console.log("17 首源已换 1028_1"); } else console.log("17 锚点未找到");
t=t.replace("'CCTV-1':0,'CCTV-13':0};","'CCTV-1':0,'CCTV-13':0,'CCTV-17':0};");
fs.writeFileSync(p,t,"utf8");