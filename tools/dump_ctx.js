const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36","Referer":"https://web.guangdianyun.tv/"}};
(async function(){
 const r=await fetch("https://web.guangdianyun.tv/live/207510?uin=3185",UA); const t=(await r.text()).replace(/\\u002F/g,"/");
 const idx=t.indexOf("1080-b54875");
 console.log("=== gdy 上下文:");
 console.log(t.slice(Math.max(0,idx-400),idx+200));
 const r2=await fetch("https://h5.jnnews.tv/davmu/share/holly/local_live/2026/11/Dj98nQF2/index.html",UA); const t2=(await r2.text()).replace(/\\u002F/g,"/");
 console.log("=== 济宁h5 len="+t2.length);
 const m8=Array.from(t2.matchAll(/([^"'\s<>]*(?:m3u8|\.flv)[^"'\s<>]*)/g)).map(function(x){return x[1];});
 console.log("  M3U8: "+Array.from(new Set(m8)).slice(0,6).join(" | "));
 const i2=t2.indexOf("m3u8"); if(i2>0) console.log("  片段: "+t2.slice(Math.max(0,i2-300),i2+150).replace(/\s+/g," "));
})();