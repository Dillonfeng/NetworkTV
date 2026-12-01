const fs=require('fs');
async function get(u,ms){ const ac=new AbortController(); const t=setTimeout(()=>ac.abort(),ms);
 try{ const r=await fetch(u,{signal:ac.signal,headers:{'User-Agent':'Mozilla/5.0'}}); const txt=await r.text(); return {s:r.status,txt}; } catch(e){ return {s:0,txt:''}; } finally{ clearTimeout(t);} }
(async function(){
 var jobs=[]; for(var n=1;n<=1200;n++) jobs.push(n);
 var res=[];
 async function w(){ while(jobs.length){ var n=jobs.shift(); var u='http://183.237.95.108:9901/tsfile/live/'+String(n).padStart(4,'0')+'_1.m3u8?key=txiptv&playlive=1&authid=0';
   var r=await get(u,2500); if(r.s===200&&/#EXTM3U/.test(r.txt)) res.push(n); } }
 await Promise.all(Array.from({length:40},w));
 res.sort(function(a,b){return a-b});
 console.error('183.237.95.108 可用: '+res.join(','));
 fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\scan_108.json',JSON.stringify(res),'utf8');
})();