const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
t=t.replace("'CCTV-15':1,'CCTV-1':1,'CCTV-13':0};","'CCTV-15':1,'CCTV-1':0,'CCTV-13':0};");
fs.writeFileSync(p,t,"utf8");
console.log(t.slice(t.indexOf("var FORCE_SRC"), t.indexOf("var FORCE_SRC")+120));