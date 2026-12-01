const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"}};
(async function(){
 const r=await fetch("http://www.rzw.com.cn/folder247/folder2217",UA); const t=await r.text();
 const lines=t.split(/\r?\n/);
 lines.forEach(function(l,i){ if(/channel_stream|ajax|\$\.get|fetch\(|url:|json|api|\.php|\.json/i.test(l)&&l.length<700) console.log(i+": "+l.trim()); });
})();