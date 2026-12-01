const fs=require("fs");
const base="E:/Home PC/NetworkTV/";
let t=fs.readFileSync(base+"tv_ui.html","utf8");
const Q="?key=txiptv&playlive=1&authid=0";
const old="http://183.237.95.108:9901/tsfile/live/1013_1.m3u8"+Q+"|http://110.72.84.44:808/hls/54/index.m3u8|http://110.72.84.64:808/hls/54/index.m3u8";
const neu="http://110.72.84.44:808/hls/54/index.m3u8|http://110.72.84.64:808/hls/54/index.m3u8|http://183.237.95.108:9901/tsfile/live/1013_1.m3u8"+Q;
if(t.indexOf(old)<0){console.log("CCTV-1源锚点未找到");process.exit(1);}
t=t.replace(old,neu);
t=t.replace("'CCTV-1':'tsfile/live/1013_1'","'CCTV-1':'hls/54'");
fs.writeFileSync(base+"tv_ui.html",t,"utf8");
console.log("ok");