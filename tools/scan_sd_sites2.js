const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"}};
const pages=["http://www.whrtv.com/","http://www.bzcm.net/","http://www.tatv.com.cn/","http://www.jnnews.tv/","http://www.linyi.gov.cn/","http://www.zbnews.net/"];
(async function(){
 for(const p of pages){
  try{
   const r=await fetch(p,UA); const t=await r.text();
   const ti=(t.match(/<title>([^<]*)<\/title>/i)||[,"(none)"])[1];
   const cnt=(t.match(/直播|频道|电视/g)||[]).length;
   console.log("=== "+p+" status="+r.status+" len="+t.length+" title="+ti.trim()+" 关键词数="+cnt);
   const m=Array.from(t.matchAll(/(?:src|href)=["']([^"']{5,150})["']/gi)).map(function(x){return x[1];});
   const rel=m.filter(function(u){return /live|zhibo|player|vod|shipin|living|zb/i.test(u);});
   console.log("  候选: "+Array.from(new Set(rel)).slice(0,8).join(" | "));
  }catch(e){ console.log("=== "+p+" FAIL "+e.message.slice(0,60)); }
 }
})();