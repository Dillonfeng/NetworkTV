const fs=require("fs");
const t=fs.readFileSync("G:/Home PC/NetworkTV/tv_ui.html","utf8");
const i=t.indexOf("var CH=[[");
const seg=t.slice(i,i+260000);
for(const nm of ["CCTV-1","CCTV-13","CCTV-17","CCTV-9","CCTV-16"]){
 const p=seg.indexOf('"'+nm+'",');
 if(p<0){ console.log(nm+" 未找到"); continue; }
 const e=seg.indexOf("]",p);
 const block=seg.slice(p,e+1).replace(/\r\n/g," ");
 console.log(block);
}