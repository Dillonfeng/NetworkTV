const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
function blk(n,u){ return '\r\n[\r\n  "'+n+'",\r\n  "",\r\n  "山东",\r\n  "720p",\r\n  "HD",\r\n  "'+u+'"\r\n ],'; }
const b1=blk("烟台经济科技","http://live.yantaitv.cn/live/27f84144e95a4652ae9e5c211b2a6b55/405f3e33ba384aa0a16014d0becd1261-1.m3u8");
const b2=blk("烟台影视频道","http://live.yantaitv.cn/live/e9f1d9045d474c31884d13fa4ffbbd16/a4a9b3704d854756907845107cc56129-1.m3u8");
let n=0;
if(t.indexOf(b1)>=0){ t=t.replace(b1,""); n++; }
if(t.indexOf(b2)>=0){ t=t.replace(b2,""); n++; }
fs.writeFileSync(p,t,"utf8");
console.log("removed "+n);