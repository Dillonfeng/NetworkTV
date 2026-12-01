const {spawnSync}=require("child_process");
const fs=require("fs");
const path=require("path");
const FF="G:/Home PC/NetworkTV/bin/ffmpeg.exe";
const got=JSON.parse(fs.readFileSync("G:/Home PC/NetworkTV/data/idx110_frames.json","utf8")).sort(function(a,b){return a.n-b.n});
const tmp="C:/Users/fhaiy/AppData/Local/Temp/idx110seq";
const args=["-hide_banner","-y","-framerate","1","-i",path.join(tmp,"%03d.png")];
for(const g of got){ args.push("-i",g.f); }
const filters=got.map(function(g,i){
 return "["+i+":v]scale=240:135,drawtext=text='"+g.n+"':x=4:y=4:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.7[t"+i+"]";
}).join(";");
const n=got.length;
const lay=got.map(function(g,i){ return (i?"|":"")+((i%8)*240)+"_"+Math.floor(i/8)*135; }).join("");
const fc=filters+";"+got.map(function(g,i){return "[t"+i+"]"}).join("")+"xstack=inputs="+n+":layout="+lay+":fill=black[out]";
args.push("-filter_complex",fc,"-map","[out]","-frames:v","1","-update","1","C:/Users/fhaiy/AppData/Local/Temp/idx110_grid.png");
const r=spawnSync(FF,args,{encoding:"utf8",maxBuffer:1<<24});
console.log("exit="+r.status);
if(r.status!==0) console.log((r.stderr||"").slice(-400));
else console.log("grid "+(fs.statSync("C:/Users/fhaiy/AppData/Local/Temp/idx110_grid.png").size/1024).toFixed(0)+"KB");