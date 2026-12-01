const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"}};
(async function(){
 const r=await fetch("https://h5.jnnews.tv/davmu/share/holly/local_live/2026/11/Dj98nQF2/index.html",UA);
 const t=await r.text();
 console.log(t.slice(0,1200).replace(/\s+/g," "));
 console.log("....");
 const i=t.search(/m3u8|playUrl|videoUrl|hls|davmu|api/i);
 if(i>0) console.log("关键: "+t.slice(Math.max(0,i-200),i+400).replace(/\s+/g," "));
})();