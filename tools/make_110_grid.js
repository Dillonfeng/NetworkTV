const {spawnSync}=require("child_process");
const fs=require("fs");
const path=require("path");
const FF="G:/Home PC/NetworkTV/bin/ffmpeg.exe";
const got=JSON.parse(fs.readFileSync("G:/Home PC/NetworkTV/data/idx110_frames.json","utf8")).sort(function(a,b){return a.n-b.n});
const tmp="C:/Users/fhaiy/AppData/Local/Temp/idx110seq"; fs.mkdirSync(tmp,{recursive:true});
got.forEach(function(g,i){ fs.copyFileSync(g.f,path.join(tmp,String(i+1).padStart(3,"0")+".png")); });
const args=["-hide_banner","-y","-framerate","1","-i",path.join(tmp,"%03d.png")];
const filters=got.map(function(g,i){
 const tx=String(i%8), ty=String(Math.floor(i/8));
 return "["+i+":v]scale=240:135,drawtext=text='"+g.n+"':x=4:y=4:fontsize=22:fontcolor=yellow:box=1:boxcolor=black@0.7[t"+i+"]";
}).join(";");
const n=got.length;
const lay=got.map(function(g,i){ const x=(i%8)*240, y=Math.floor(i/8)*135; return (i?"|":"")+x+"_"+y; }).join("");
const fc=filters+";"+got.map(function(g,i){return "[t"+i+"]"}).join("")+"xstack=inputs="+n+":layout="+lay+":fill=black[out]";
for(let i=1;i<n;i++){ args.push("-i",path.join(tmp,String(i+1).padStart(3,"0")+".png")); }
fs.copyFileSync(got[0].f,path.join(tmp,"001.png"));
args.push("-filter_complex",fc,"-map","[out]","C:/Users/fhaiy/AppData/Local/Temp/idx110_grid.png");
const r=spawnSync(FF,args,{encoding:"utf8",maxBuffer:1<<24});
console.log("exit="+r.status);
if(r.status!==0) console.log((r.stderr||"").slice(-500));
else console.log("grid ok "+(fs.statSync("C:/Users/fhaiy/AppData/Local/Temp/idx110_grid.png").size/1024).toFixed(0)+"KB");