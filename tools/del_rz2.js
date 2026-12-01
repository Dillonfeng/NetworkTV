const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
const blk='\r\n[\r\n  "日照经济生活",\r\n  "",\r\n  "山东",\r\n  "480p",\r\n  "SD",\r\n  "http://127.0.0.1:8321/rz?c=ggpd"\r\n ],';
if(t.indexOf(blk)<0){ console.log("NOT FOUND"); process.exit(1); }
t=t.replace(blk,"");
fs.writeFileSync(p,t,"utf8");
console.log("removed");