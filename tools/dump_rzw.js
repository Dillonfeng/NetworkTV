const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"}};
(async function(){
 const p="http://www.rzw.com.cn/folder247/folder2217";
 const r=await fetch(p,UA); const t=await r.text();
 const lines=t.split(/\r?\n/);
 lines.forEach(function(l,i){
   if(/m3u8|aliplayer|source|player|vid|playauth|http:\/\/[0-9]|hls|live\//i.test(l) && l.length<600) console.log(i+": "+l.trim());
 });
 console.log("=== /live 页");
 try{ const r2=await fetch("http://www.rzw.com.cn/live",UA); const t2=await r2.text(); console.log("len="+t2.length); const l2=t2.split(/\r?\n/); l2.forEach(function(l,i){ if(/m3u8|source|vid|playauth|player|hls/i.test(l)&&l.length<600) console.log(i+": "+l.trim()); }); }catch(e){ console.log("live FAIL "+e.message); }
})();