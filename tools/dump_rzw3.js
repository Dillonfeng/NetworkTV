const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"}};
(async function(){
 const r=await fetch("http://www.rzw.com.cn/folder247/folder2217",UA); const t=await r.text();
 const lines=t.split(/\r?\n/);
 console.log(lines.slice(458,480).join("\n"));
 console.log("---- 试 channel.php");
 for(const q of ["","?type=live","?channel=1","?act=live"]){
  try{ const r2=await fetch("https://mapi.rzw.com.cn/api/v1/channel.php"+q,UA); const t2=await r2.text(); console.log(q+" => "+r2.status+" len="+t2.length+" ; "+t2.slice(0,260).replace(/\s+/g," ")); }catch(e){ console.log(q+" FAIL "+e.message); }
 }
})();