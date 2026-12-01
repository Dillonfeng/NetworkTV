async function chk(host,n){
  try{ const c=new AbortController(); const t=setTimeout(()=>c.abort(),6000);
    const r=await fetch('http://'+host+':9901/tsfile/live/'+n+'_1.m3u8?key=txiptv&playlive=1&authid=0',{signal:c.signal});
    clearTimeout(t); if(!r.ok) return false; const txt=await r.text(); return txt.indexOf('#EXTM3U')>=0;
  }catch(e){return false}
}
(async()=>{
  for(const host of ['183.237.95.108','120.198.84.146']){
    const ids=[]; for(let i=1107;i<=1160;i++) ids.push(i);
    const ok=[]; const q=ids.slice();
    await Promise.all(Array.from({length:8},async()=>{while(q.length){const n=q.shift(); if(await chk(host,n)) ok.push(n);}}));
    ok.sort((a,b)=>a-b);
    console.log(host+' 1107-1160 存活: '+(ok.join(',')||'无'));
  }
})();