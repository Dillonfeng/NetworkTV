const UA={headers:{"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36"}};
(async function(){
 const r=await fetch("https://mapi.rzw.com.cn/api/v1/channel.php",UA);
 const j=await r.json();
 j.forEach(function(c){
   const cs=(c.channel_stream&&c.channel_stream[0])||{};
   console.log(c.id+" | "+c.name+" | audio_only="+c.audio_only+" | "+((cs.m3u8||"").slice(0,120)));
 });
})();