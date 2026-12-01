const fs=require("fs");
const files=["G:/Home PC/NetworkTV/data/sd_mobile/base123.txt","G:/Home PC/NetworkTV/data/sd_mobile/zb.txt"];
const targets=["CCTV10","CCTV-10","CCTV11","CCTV-11","CCTV14","CCTV-14","CCTV15","CCTV-15","CCTV16","CCTV17","CCTV-16","CCTV-17","CCTV1\b","CCTV9"];
const out={};
for(const f of files){
 const lines=fs.readFileSync(f,"utf8").split(/\r?\n/);
 for(const l of lines){
  const t=l.trim(); if(!t||!t.includes("http")) continue;
  const name=t.split(",")[0]||"";
  const url=(t.match(/https?:\/\/\S+/)||[])[0]; if(!url) continue;
  for(const tg of targets){
   const re=new RegExp(tg.replace("\\b","")+"$");
   if(name.replace(/\s/g,"").toUpperCase().includes(tg.replace("\\b","").toUpperCase())||new RegExp(tg,"i").test(name)){
     (out[name]=out[name]||[]).push(url); break;
   }
  }
 }
}
const keys=Object.keys(out);
console.log("命中名称数 "+keys.length);
keys.forEach(function(k){ console.log(k+" => "+out[k].length+" 条"); });
fs.writeFileSync("G:/Home PC/NetworkTV/data/cctv_src_cand.json",JSON.stringify(out,null,1));