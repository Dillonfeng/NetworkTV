const fs=require('fs');
const P='G:/Home PC/NetworkTV/tv_ui.html';
let t=fs.readFileSync(P,'utf8');
function ent(name,url){ return '[\r\n  "'+name+'",\r\n  "",\r\n  "山东",\r\n  "1080p",\r\n  "HD",\r\n  "'+url+'"\r\n ],\r\n'; }
const items=[
 ent('东营新闻综合','http://1.94.31.214/php/qilu.php?id=dyxwzh'),
 ent('东营公共','http://1.94.31.214/php/qilu.php?id=dygg'),
 ent('德州经济生活','http://1.94.31.214/php/qilu.php?id=dzjjsh'),
];
const anchor='  "http://1.94.31.214/php/qilu.php?id=wfqzzh"\r\n ],\r\n';
if(t.indexOf('东营新闻综合')>=0){ console.log('已存在，跳过'); process.exit(0); }
if(t.indexOf(anchor)<0){ console.log('锚点缺失'); process.exit(1); }
t=t.replace(anchor, anchor+items.join(''));
fs.writeFileSync(P,t,'utf8');
console.log('插入 3 条完成');