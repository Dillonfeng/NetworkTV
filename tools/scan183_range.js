const fs=require('fs');
const HOST='http://183.237.95.108:9901/tsfile/live/';
const Q='.m3u8?key=txiptv&playlive=1&authid=0';
const RANGE=[]; for(let i=1000;i<=1300;i++) RANGE.push(i);
async function chk(n){
  try{
    const c=new AbortController(); const t=setTimeout(()=>c.abort(),7000);
    const r=await fetch(HOST+n+'_1'+Q,{signal:c.signal});
    clearTimeout(t);
    if(!r.ok) return null;
    const txt=await r.text();
    if(txt.indexOf('#EXTM3U')<0) return null;
    return {n, seg:(txt.match(/#EXTINF/g)||[]).length};
  }catch(e){ return null; }
}
(async()=>{
  const out=[]; const q=RANGE.slice();
  const W=Array.from({length:10},async()=>{ while(q.length){ const n=q.shift(); const r=await chk(n); if(r){ out.push(r); } } });
  await Promise.all(W);
  console.log('存活='+out.length);
  out.sort((a,b)=>a.n-b.n);
  fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\scan183_range.json',JSON.stringify(out,null,1),'utf8');
  console.log(out.map(o=>o.n).join(','));
})();