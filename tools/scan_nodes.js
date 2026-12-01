const fs=require('fs');
const OUT='G:\\Home PC\\NetworkTV\\data\\scan_20261129.json';
const hosts=[
 {k:'110', base:'http://110.72.84.44:808/hls/%s/index.m3u8', fmt:'n', from:1,to:130},
 {k:'112', base:'http://112.27.5.218:9901/tsfile/live/%s_1.m3u8?key=txiptv&playlive=1&authid=0', fmt:'4', from:1,to:400},
 {k:'183', base:'http://183.239.248.218:8181/tsfile/live/%s_1.m3u8?key=txiptv&playlive=1&authid=0', fmt:'4', from:1,to:400},
 {k:'218', base:'http://218.13.138.139:59901/tsfile/live/%s_1.m3u8?key=txiptv&playlive=1&authid=0', fmt:'4', from:1,to:400},
 {k:'222', base:'http://222.169.85.8:9901/tsfile/live/%s_1.m3u8?key=txiptv&playlive=1&authid=0', fmt:'4', from:1,to:400}
];
function code(fmt,n){ return fmt==='4'? String(n).padStart(4,'0') : String(n); }
async function get(u,ms){ const ac=new AbortController(); const t=setTimeout(()=>ac.abort(),ms);
 try{ const r=await fetch(u,{signal:ac.signal,headers:{'User-Agent':'Mozilla/5.0'}});
  const txt=await r.text(); return {s:r.status,txt:txt}; } catch(e){ return {s:0,txt:''}; } finally{ clearTimeout(t);} }
(async()=>{
 const jobs=[];
 for(const h of hosts) for(let n=h.from;n<=h.to;n++) jobs.push({h,n});
 const res={}; let done=0;
 async function worker(){ while(jobs.length){ const j=jobs.shift(); const u=j.h.base.replace('%s',code(j.h.fmt,j.n));
   const r=await get(u,2500);
   if(r.s===200 && /#EXTM3U/.test(r.txt)){ (res[j.h.k]=res[j.h.k]||[]).push({n:j.n,u:u}); }
   done++; if(done%100===0) process.stderr.write('.');
 } }
 await Promise.all(Array.from({length:40},worker));
 const total=Object.values(res).reduce((a,b)=>a+b.length,0);
 console.error('\n可播编号总数 '+total);
 for(const k of Object.keys(res)) console.error(k+': '+res[k].map(x=>x.n).join(','));
 fs.writeFileSync(OUT,JSON.stringify(res,null,0),'utf8');
 console.error('写入 '+OUT);
})();