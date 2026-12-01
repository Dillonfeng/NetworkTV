const fs=require('fs');
const P='G:/Home PC/NetworkTV/tv_ui.html';
let t=fs.readFileSync(P,'utf8');
if(t.indexOf('清远综合')>=0){ console.log('已存在'); process.exit(0); }
const anchor='  "http://v.zsbtv.com.cn/lsdream/qTl38me/1000/live.m3u8"\r\n ],\r\n';
const add='[\r\n  "清远综合",\r\n  "",\r\n  "广东",\r\n  "1080p",\r\n  "HD",\r\n  "https://vlivestream.qyrb.cn/qyLiveSlow/74.m3u8"\r\n ],\r\n';
if(t.indexOf(anchor)<0){ console.log('锚点缺失'); process.exit(1); }
t=t.replace(anchor, anchor+add);
fs.writeFileSync(P,t,'utf8');
console.log('插入完成');