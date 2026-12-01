// 通用 tsfile 编号区间探活扫描
// 用法: node scan_tsfile.js <host前缀> <start> <end> <并发> <输出json>
const fs=require('fs');
const PRE=process.argv[2];
const Q='.m3u8?key=txiptv&playlive=1&authid=0';
const S=parseInt(process.argv[3]), E=parseInt(process.argv[4]);
const W=parseInt(process.argv[5]||'18');
const OUTJ=process.argv[6]||'';
const RANGE=[]; for(let i=S;i<=E;i++) RANGE.push(i);
async function chk(n){
  try{
    const c=new AbortController(); const t=setTimeout(()=>c.abort(),6000);
    const r=await fetch(PRE+n+'_1'+Q,{signal:c.signal});
    clearTimeout(t);
    if(!r.ok) return null;
    const txt=await r.text();
    if(txt.indexOf('#EXTM3U')<0) return null;
    return {n, seg:(txt.match(/#EXTINF/g)||[]).length};
  }catch(e){ return null; }
}
(async()=>{
  const out=[]; const q=RANGE.slice();
  const wk=Array.from({length:W},async()=>{ while(q.length){ const n=q.shift(); const r=await chk(n); if(r) out.push(r); } });
  await Promise.all(wk);
  out.sort((a,b)=>a.n-b.n);
  console.log('range '+S+'-'+E+' 存活='+out.length);
  console.log(out.map(o=>o.n).join(','));
  if(OUTJ) fs.writeFileSync(OUTJ, JSON.stringify(out,null,1),'utf8');
})();