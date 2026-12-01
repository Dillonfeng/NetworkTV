const H={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36","Referer":"https://h5.jnnews.tv/","Origin":"https://h5.jnnews.tv"};
(async function(){
 for(const id of ["Dj98nQF2","Rkxaxl17"]){
  try{ const r=await fetch("https://api.jnnews.tv/peony/v3/live/info/"+id,{headers:H}); const t=await r.text();
   console.log("=== "+id+" status="+r.status+" len="+t.length);
   const j=JSON.parse(t);
   const d=j.data||j;
   console.log("  标题: "+(d.title||d.name||""));
   const s=JSON.stringify(d);
   const m8=s.match(/https?:\/\/[^"\\]*(?:m3u8|flv)[^"\\]*/g);
   console.log("  流: "+(m8?Array.from(new Set(m8)).slice(0,4).join(" | "):"无"));
   if(!m8) console.log("  片段: "+s.slice(0,500));
  }catch(e){ console.log("=== "+id+" FAIL "+e.message.slice(0,80)); }
 }
})();