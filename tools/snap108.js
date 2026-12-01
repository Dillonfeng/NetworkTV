const fs=require('fs'),path=require('path'),{execFile}=require('child_process');
const FF='G:\\Home PC\\NetworkTV\\bin\\ffmpeg.exe';
const DIR=process.env.TEMP+'\\ntv108';
fs.mkdirSync(DIR,{recursive:true});
const ids=JSON.parse(fs.readFileSync('G:\\Home PC\\NetworkTV\\data\\scan_108.json','utf8'));
var done=0,out=[];
function one(n){ const u='http://183.237.95.108:9901/tsfile/live/'+String(n).padStart(4,'0')+'_1.m3u8?key=txiptv&playlive=1&authid=0';
 const f=path.join(DIR,String(n)+'.jpg');
 return new Promise(function(res){ execFile(FF,['-hide_banner','-y','-analyzeduration','2M','-probesize','2M','-i',u,'-frames:v','1','-vf','scale=480:-1','-q:v','4',f],{timeout:25000,maxBuffer:1<<22},function(e,so,se){
   var r='DEAD'; var m=/Video:.*?,\s*(\d{2,4})x(\d{2,4})/.exec(se||''); if(m) r=m[1]+'x'+m[2];
   var fm=/(\d+(?:\.\d+)?)\s*fps/.exec(se||''); var fps=fm?fm[1]:'';
   var ok=fs.existsSync(f);
   res({n:n,u:u,res:ok?r:'DEAD',fps:fps,file:ok?f:''});
 }); }); }
(async function(){ var q=ids.slice();
 async function w(){ while(q.length){ var n=q.shift(); var r=await one(n); out.push(r); done++; if(done%20===0) process.stderr.write('.'); } }
 await Promise.all(Array.from({length:6},w));
 out.sort(function(a,b){return a.n-b.n});
 fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\snap108.json',JSON.stringify(out,null,0),'utf8');
 console.error('\n抓 '+out.filter(function(x){return x.res!=='DEAD';}).length+'/'+out.length);
})();