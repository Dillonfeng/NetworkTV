const fs=require('fs'),path=require('path'),{execFile}=require('child_process');
const FF='G:\\Home PC\\NetworkTV\\bin\\ffmpeg.exe';
const DIR=process.env.TEMP+'\\ntvlogo';
fs.mkdirSync(DIR,{recursive:true});
const ids=[110,112,114,115,116,118,123,128,129,133,134,139,141,142,100,101,102,103,104,105];
function url(k,n){ return 'http://112.27.5.218:9901/tsfile/live/'+String(n).padStart(4,'0')+'_1.m3u8?key=txiptv&playlive=1&authid=0'; }
function snap(n,idx){
 return new Promise(function(res){ const full=path.join(DIR,'f'+n+'.jpg'), f=path.join(DIR,'L'+String(idx).padStart(2,'0')+'_'+n+'.jpg');
  execFile(FF,['-hide_banner','-y','-analyzeduration','2M','-probesize','2M','-i',url('112',n),'-frames:v','1','-q:v','2',full],{timeout:25000,maxBuffer:1<<22},function(e,so,se){
   if(!fs.existsSync(full)) return res(false);
   execFile(FF,['-hide_banner','-y','-i',full,'-vf','crop=min(iw\\,640):min(ih\\,360):0:0,scale=640:-1','-q:v','3',f],{timeout:15000},function(){ res(fs.existsSync(f)); });
  }); });
}
(async function(){ var idx=0; const q=ids.slice();
 async function w(){ while(q.length){ var n=q.shift(); var ok=await snap(n,idx); idx++; if(!ok) fs.writeFileSync(path.join(DIR,'DEAD_'+n+'.txt'),''); } }
 await Promise.all(Array.from({length:4},w));
 console.log('done '+idx);
})();