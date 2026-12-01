const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
if(t.indexOf("烟台经济科技")>=0){ console.log("ALREADY"); process.exit(0); }
const anchor='[\r\n  "烟台新闻综合",\r\n  "",\r\n  "山东",\r\n  "1080p",\r\n  "HD",\r\n  "http://live.yantaitv.cn/live/212803c257394d429606a0815d20e3ce/710c510f5a5441cb8fc062e2dd3e1a76.m3u8"\r\n ],';
if(t.indexOf(anchor)<0){ console.log("ANCHOR MISS"); process.exit(1); }
function ent(name,q,url){ return '[\r\n  "'+name+'",\r\n  "",\r\n  "山东",\r\n  "'+q+'",\r\n  "HD",\r\n  "'+url+'"\r\n ],'; }
const add="\r\n"+ent("烟台经济科技","720p","http://live.yantaitv.cn/live/27f84144e95a4652ae9e5c211b2a6b55/405f3e33ba384aa0a16014d0becd1261-1.m3u8")+"\r\n"+ent("烟台影视频道","720p","http://live.yantaitv.cn/live/e9f1d9045d474c31884d13fa4ffbbd16/a4a9b3704d854756907845107cc56129-1.m3u8");
t=t.replace(anchor, anchor+add);
fs.writeFileSync(p,t,"utf8");
console.log("inserted yantai 2");