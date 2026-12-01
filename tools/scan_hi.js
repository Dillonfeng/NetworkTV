const fs=require('fs');
const hosts=[
 {k:'112', base:'http://112.27.5.218:9901/tsfile/live/%s_1.m3u8?key=txiptv&playlive=1&authid=0'},
 {k:'183', base:'http://183.239.248.218:8181/tsfile/live/%s_1.m3u8?key=txiptv&playlive=1&authid=0'},
 {k:'218', base:'http://218.13.138.139:59901/tsfile/live/%s_1.m3u8?key=txiptv&playlive=1&authid=0'},
 {k:'222', base:'http://222.169.85.8:9901/tsfile/live/%s_1.m3u8?key=txiptv&playlive=1&authid=0'}
];
async function get(u,ms){ const ac=new AbortController(); const t=setTimeout(()=>ac.abort(),ms);
 try{ const r=await fetch(u,{signal:ac.signal,headers:{'User-Agent':'Mozilla/5.0'}}); const txt=await r.text(); return {s:r.status,txt}; } catch(e){ return {s:0,txt:''}; } finally{ clearTimeout(t);} }
(async()=>{
 const jobs=[]; for(const h of hosts) for(let n=1000;n<=1200;n++) jobs.push({h,n});
 const res={};
 async function worker(){ while(jobs.length){ const j=jobs.shift(); const u=j.h.base.replace('%s',String(j.n));
  const r=await get(u,2500); if(r.s===200&&/#EXTM3U/.test(r.txt)) (res[j.h.k]=res[j.h.k]||[]).push({n:j.n,u});
 } }
 await Promise.all(Array.from({length:40},worker));
 for(const k of Object.keys(res)) console.error(k+' 1000+: '+res[k].map(x=>x.n).join(','));
 const old=JSON.parse(fs.readFileSync('G:\\Home PC\\NetworkTV\\data\\scan_20261129.json','utf8'));
 for(const k of Object.keys(res)) old[k]=(old[k]||[]).concat(res[k]);
 fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\scan_20261129.json',JSON.stringify(old,null,0),'utf8');
})();