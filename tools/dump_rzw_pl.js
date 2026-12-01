const UA={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36","Referer":"https://www.rzw.com.cn/"};
(async function(){
 const r=await fetch("https://mapi.rzw.com.cn/api/v1/channel.php",{headers:{'User-Agent':UA['User-Agent']}});
 const j=await r.json();
 const fu=j[0].channel_stream[0].m3u8;
 console.log("master URL: "+fu);
 const m=await fetch(fu,{headers:UA}); console.log("master:\n"+await m.text());
 const sub=(await m.text()).split(/\n/).filter(function(x){return x&&x[0]!=="#";})[0];
 const subUrl=new URL(sub,fu).href;
 console.log("sub URL: "+subUrl);
 const s=await fetch(subUrl,{headers:UA}); const st=await s.text();
 console.log("sub status="+s.status+" len="+st.length);
 console.log(st.split(/\n/).slice(0,6).join("\n"));
})();