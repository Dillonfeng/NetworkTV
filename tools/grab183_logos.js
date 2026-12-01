const { execFile } = require('child_process');
const fs=require('fs');
const FF='G:\\Home PC\\NetworkTV\\bin\\ffmpeg.exe';
const OUT='C:\\Users\\fhaiy\\AppData\\Local\\Temp\\gd108\\';
if(!fs.existsSync(OUT)) fs.mkdirSync(OUT,{recursive:true});
const HOST='http://183.237.95.108:9901/tsfile/live/';
const Q='.m3u8?key=txiptv&playlive=1&authid=0';
const IDS=[]; for(let i=1032;i<=1106;i++) IDS.push(i);
function grab(n){
  return new Promise(res=>{
    const url=HOST+n+'_1'+Q;
    const out=OUT+'g_'+n+'.jpg';
    execFile(FF,['-hide_banner','-y','-loglevel','error','-analyzeduration','2M','-probesize','2M','-i',url,'-t','10','-ss','5','-frames:v','1',
      '-vf','crop=iw*0.5:ih*0.25:0:0,scale=900:450,drawtext=text=\''+n+'\':x=10:y=10:fontsize=44:fontcolor=yellow:box=1:boxcolor=black',out],
      {timeout:25000},(e)=>{ res({n, ok: !e && fs.existsSync(out)}); });
  });
}
(async()=>{
  const ok=[]; const q=IDS.slice();
  const W=Array.from({length:6},async()=>{ while(q.length){ const n=q.shift(); const r=await grab(n); if(r.ok) ok.push(n); } });
  await Promise.all(W);
  console.log('抓到='+ok.length+'/'+IDS.length);
  ok.sort((a,b)=>a-b);
  console.log(ok.join(','));
})();