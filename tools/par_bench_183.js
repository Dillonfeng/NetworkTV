const H={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"};
const PL="http://183.239.248.218:8181/tsfile/live/0010_1.m3u8?key=txiptv&playlive=1&authid=0";
async function get(u){ const r=await fetch(u,{headers:H}); return await r.arrayBuffer(); }
(async function(){
 const t=await (await fetch(PL,{headers:H})).text();
 const base=PL.split("?")[0].replace(/[^/]*$/,"");
 const segs=Array.from(t.matchAll(/([^#\s][^\r\n]*\.ts[^\r\n]*(?:\r?\n)?)/g)).map(function(x){return new URL(x[1].trim(),base).href;});
 console.log("分片数="+segs.length);
 const test=segs.slice(-8); if(test.length<4){ console.log("分片太少"); return; }
 async function run(par,n){
   const list=test.slice(0,n); const t0=Date.now(); let bytes=0;
   let i=0;
   const W=Array.from({length:par},async function(){
     while(i<list.length){ const k=i++; try{ const b=await get(list[k]); bytes+=b.byteLength; }catch(e){} }
   });
   await Promise.all(W);
   const ms=Date.now()-t0;
   console.log("并发 "+par+" 拉 "+n+" 片 => "+(ms/1000).toFixed(2)+"s, "+(bytes/1048576).toFixed(1)+"MB, "+(bytes/1048576/(ms/1000)).toFixed(2)+"MB/s");
 }
 await run(1,4); await run(2,4); await run(3,6); await run(6,6);
})();