const {spawnSync}=require("child_process");
const fs=require("fs");
const FF="G:/Home PC/NetworkTV/bin/ffmpeg.exe";
const got=JSON.parse(fs.readFileSync("G:/Home PC/NetworkTV/data/idx110_frames.json","utf8")).sort(function(a,b){return a.n-b.n});
const args=["-hide_banner","-y"];
for(const g of got){ args.push("-i",g.f); }
const filters=got.map(function(g,i){ return "["+i+":v]crop=200:80:0:0,scale=300:120,drawtext=text='"+g.n+"':x=2:y=96:fontsize=18:fontcolor=yellow:box=1:boxcolor=black@0.8[t"+i+"]"; }).join(";");
const n=got.length;
const lay=got.map(function(g,i){ return (i?"|":"")+((i%8)*300)+"_"+Math.floor(i/8)*120; }).join("");
const fc=filters+";"+got.map(function(g,i){return "[t"+i+"]"}).join("")+"xstack=inputs="+n+":layout="+lay+":fill=black[out]";
args.push("-filter_complex",fc,"-map","[out]","-frames:v","1","-update","1","-q:v","5","C:/Users/fhaiy/AppData/Local/Temp/logo_grid.jpg");
const r=spawnSync(FF,args,{encoding:"utf8",maxBuffer:1<<24});
console.log("exit="+r.status+" "+(r.status===0?(fs.statSync("C:/Users/fhaiy/AppData/Local/Temp/logo_grid.jpg").size/1024).toFixed(0)+"KB":(r.stderr||"").slice(-300)));