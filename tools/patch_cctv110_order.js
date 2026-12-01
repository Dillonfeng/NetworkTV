const fs=require("fs");
const p="G:/Home PC/NetworkTV/tv_ui.html";
let t=fs.readFileSync(p,"utf8");
const map={"CCTV-10":"99","CCTV-11":"100","CCTV-14":"105","CCTV-15":"102"};
let changed=0;
for(const nm of Object.keys(map)){
 const idx=t.indexOf('"'+nm+'",\r\n  "",\r\n  "央视"');
 if(idx<0){ console.log(nm+" 锚点未找到"); continue; }
 const start=t.indexOf('"',t.indexOf('"HD"',idx))+1;
 const end=t.indexOf('"',start);
 const urls=t.slice(start,end).split("|");
 const n=map[nm];
 const p44="http://110.72.84.44:808/hls/"+n+"/index.m3u8";
 const p64="http://110.72.84.64:808/hls/"+n+"/index.m3u8";
 const rest=urls.filter(function(u){return !/110\.72\.84\.(44|64):808\/hls\//.test(u);});
 const mine=urls.filter(function(u){return /110\.72\.84\.(44|64):808\/hls\//.test(u);});
 const nu=[p44,p64].concat(mine.filter(function(u){return u!==p44&&u!==p64;})).concat(rest).join("|");
 t=t.slice(0,start)+nu+t.slice(end);
 changed++;
 console.log(nm+" => "+nu);
}
fs.writeFileSync(p,t,"utf8");
console.log("changed="+changed);