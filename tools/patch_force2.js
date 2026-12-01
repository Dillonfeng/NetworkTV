const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
t=t.replace("var FORCE_SRC={'CCTV-10':0,'CCTV-11':1,'CCTV-14':0,'CCTV-15':0};","var FORCE_SRC={'CCTV-10':0,'CCTV-11':1,'CCTV-14':0,'CCTV-15':1,'CCTV-1':1,'CCTV-13':0};");
const a17="http://74.91.26.218:82/live/cctv17hd.m3u8|http://198.204.228.26/live/cctv17hd.m3u8|http://192.151.150.154/live/cctv17hd.m3u8";
if(t.indexOf(a17)>=0){
  t=t.replace(a17,"http://110.72.84.44:808/hls/98/index.m3u8|http://110.72.84.64:808/hls/98/index.m3u8|"+a17);
  console.log("17 源已补");
} else console.log("17 源锚点未找到");
fs.writeFileSync(p,"utf8"=== "utf8"?t:t,"utf8");