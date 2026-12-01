const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"}};
const pages=["http://www.rzw.com.cn/folder247/folder2217","http://www.whrtv.com/","http://www.bzcm.net/","http://www.tatv.com.cn/"];
(async function(){
 for(const p of pages){
  try{
   const ctl=new AbortController(); const to=setTimeout(function(){ctl.abort()},15000);
   const r=await fetch(p,Object.assign({signal:ctl.signal},UA)); clearTimeout(to);
   const t=await r.text();
   console.log("=== "+p+"  status="+r.status+" len="+t.length);
   const m8=Array.from(t.matchAll(/([^"'\s<>]*(?:m3u8|\.flv)[^"'\s<>]*)/g)).map(function(x){return x[1]});
   if(m8.length) console.log("  M3U8: "+Array.from(new Set(m8)).slice(0,10).join(" , "));
   const at=Array.from(t.matchAll(/(?:src|href)=["']([^"']{5,140})["']/g)).map(function(x){return x[1];
   });
   const rel=at.filter(function(u){return /live|zhibo|zb|play|player|tv|video|iframe|shipin/i.test(u);});
   console.log("  链接: "+Array.from(new Set(rel)).slice(0,12).join(" | "));
  }catch(e){ console.log("=== "+p+" FAIL "+e.message); }
 }
})();