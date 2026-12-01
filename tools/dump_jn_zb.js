const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"}};
const pages=["http://www.jnnews.tv/zhibo/index.html","https://web.guangdianyun.tv/live/207510?uin=3185","https://web.guangdianyun.tv/live/207606?uin=3185"];
(async function(){
 for(const p of pages){
  try{
   const r=await fetch(p,UA); const t=await r.text();
   console.log("=== "+p+" status="+r.status+" len="+t.length);
   const m8=Array.from(t.matchAll(/([^"'\s<>\\]*(?:m3u8|\.flv)[^"'\s<>\\]*)/g)).map(function(x){return x[1];});
   if(m8.length) console.log("  M3U8: "+Array.from(new Set(m8)).slice(0,8).join(" | "));
   const api=Array.from(t.matchAll(/["'](https?:\/\/[^"']*(?:api|live|room|channel)[^"']*)["']/g)).map(function(x){return x[1];});
   if(api.length) console.log("  API: "+Array.from(new Set(api)).slice(0,8).join(" | "));
   const ids=Array.from(t.matchAll(/(?:roomId|room_id|uu?in|liveId)["']?\s*[:=]\s*["']?(\d+)/g)).map(function(x){return x[0];});
   if(ids.length) console.log("  ID: "+Array.from(new Set(ids)).slice(0,8).join(" | "));
  }catch(e){ console.log("=== "+p+" FAIL "+e.message.slice(0,70)); }
 }
})();