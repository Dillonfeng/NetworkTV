const fs=require("fs");
const t=fs.readFileSync("G:/Home PC/NetworkTV/tv_ui.html","utf8");
const i=t.indexOf("var CH=[[");
const seg=t.slice(i,i+200000);
for(const nm of ["CCTV-10","CCTV-11","CCTV-14","CCTV-15"]){
 const p=seg.indexOf('"'+nm+'"');
 if(p<0){ console.log(nm+" 未找到"); continue; }
 console.log("=== "+nm);
 console.log(seg.slice(p, p+420));
}