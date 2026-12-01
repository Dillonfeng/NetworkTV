const {spawn}=require("child_process");
const fs=require("fs");
const path=require("path");
const FF="G:/Home PC/NetworkTV/bin/ffmpeg.exe";
const nums=[1,2,3,4,5,6,7,8,9,10,11,12,14,16,17,18,20,24,25,26,29,30,31,33,34,35,36,37,38,39,40,41,42,44,45,46,47,48,49,50,53,54,55,56,57,58,59,61,97,98,99,100,101,102,105,106,113,114,115,116,117,118,129];
const out="C:/Users/fhaiy/AppData/Local/Temp/idx110";
fs.mkdirSync(out,{recursive:true});
function shot(n){
 return new Promise(function(res){
  const f=path.join(out,String(n).padStart(3,"0")+".png");
  const p=spawn(FF,["-hide_banner","-y","-analyzeduration","1M","-probesize","1M","-i","http://110.72.84.64:808/hls/"+n+"/index.m3u8","-frames:v","1","-vf","scale=320:180","-t","6",f]);
  const to=setTimeout(function(){ try{p.kill()}catch(e){} },20000);
  p.on("close",function(){ clearTimeout(to); res(fs.existsSync(f)&&fs.statSync(f).size>5000?f:null); });
 });
}
(async function(){
 const q=nums.slice(); const got=[];
 const W=Array.from({length:6},async function(){
  while(q.length){ const n=q.shift(); const f=await shot(n); if(f) got.push({n:n,f:f}); }
 });
 await Promise.all(W);
 console.log("成功抓帧 "+got.length+"/"+nums.length);
 fs.writeFileSync("G:/Home PC/NetworkTV/data/idx110_frames.json",JSON.stringify(got,null,1));
 console.log(got.map(function(x){return x.n}).join(","));
})();