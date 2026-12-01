const UA={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36","Referer":"https://www.rzw.com.cn/"};
async function t(u,label){
 try{ const r=await fetch(u,{headers:UA}); const t=await r.text(); console.log(label+" => "+r.status+" len="+t.length+" | "+t.slice(0,80).replace(/\s+/g," ")); }
 catch(e){ console.log(label+" FAIL "+e.message); }
}
(async function(){
 const r=await fetch("https://mapi.rzw.com.cn/api/v1/channel.php",{headers:{'User-Agent':UA['User-Agent']}});
 const j=await r.json(); const full=j[0].channel_stream[0].m3u8;
 const base=full.split('?')[0]; const q=full.split('?')[1];
 await t(base, "无参数");
 await t(full, "新签名");
 await t(base+"?_upt=0000"+q.slice(9), "坏签名");
 const oldupt = q.split('=')[1];
 await t(base+"?_upt="+oldupt, "同签名再取");
})();