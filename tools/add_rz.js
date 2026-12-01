const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
if(t.indexOf("日照新闻综合")>=0){ console.log("ALREADY"); process.exit(0); }
const anchor='[\r\n  "德州经济生活",\r\n  "",\r\n  "山东",\r\n  "1080p",\r\n  "HD",\r\n  "http://1.94.31.214/php/qilu.php?id=dzjjsh"\r\n ],';
if(t.indexOf(anchor)<0){ console.log("ANCHOR MISS"); process.exit(1); }
function ent(name,q,label,url){ return '[\r\n  "'+name+'",\r\n  "",\r\n  "山东",\r\n  "'+q+'",\r\n  "'+label+'",\r\n  "'+url+'"\r\n ],'; }
const add="\r\n"+ent("日照新闻综合","720p","HD","http://127.0.0.1:8321/rz?c=xwzh")+"\r\n"+ent("日照经济生活","480p","SD","http://127.0.0.1:8321/rz?c=ggpd");
t=t.replace(anchor, anchor+add);
fs.writeFileSync(p,t,"utf8");
console.log("inserted");