const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
const Q="?key=txiptv&playlive=1&authid=0";
const cases=[
 ["http://183.237.95.108:9901/tsfile/live/1022_1.m3u8"+Q+"|http://183.239.248.218:8181/tsfile/live/0010_1.m3u8"+Q+"|http://110.72.84.44:808/hls/99/index.m3u8",
  "http://110.72.84.44:808/hls/99/index.m3u8|http://110.72.84.64:808/hls/99/index.m3u8|http://183.239.248.218:8181/tsfile/live/0010_1.m3u8"+Q],
 ["http://183.237.95.108:9901/tsfile/live/1023_1.m3u8"+Q+"|http://183.239.248.218:8181/tsfile/live/0011_1.m3u8"+Q+"|http://110.72.84.44:808/hls/100/index.m3u8",
  "http://110.72.84.44:808/hls/100/index.m3u8|http://110.72.84.64:808/hls/100/index.m3u8|http://183.239.248.218:8181/tsfile/live/0011_1.m3u8"+Q],
 ["http://183.237.95.108:9901/tsfile/live/1026_1.m3u8"+Q+"|http://183.239.248.218:8181/tsfile/live/0015_1.m3u8"+Q+"|http://110.72.84.44:808/hls/102/index.m3u8",
  "http://110.72.84.44:808/hls/102/index.m3u8|http://110.72.84.64:808/hls/102/index.m3u8|http://183.239.248.218:8181/tsfile/live/0015_1.m3u8"+Q],
 ["http://183.237.95.108:9901/tsfile/live/1096_1.m3u8"+Q+"|http://192.151.150.154/live/cctv14hd.m3u8|http://74.91.26.218:82/live/cctv14hd.m3u8|http://110.72.84.44:808/hls/105/index.m3u8",
  "http://110.72.84.44:808/hls/105/index.m3u8|http://110.72.84.64:808/hls/105/index.m3u8|http://183.237.95.108:9901/tsfile/live/1096_1.m3u8"+Q]
];
let n=0;
for(const [a,b] of cases){ if(t.indexOf(a)>=0){ t=t.replace(a,b); n++; } }
fs.writeFileSync(p,t,"utf8");
console.log("replaced="+n+"/4");