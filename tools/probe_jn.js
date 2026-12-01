const H={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36","Accept":"text/html,application/xhtml+xml,*/*","Accept-Language":"zh-CN,zh;q=0.9"};
const urls=["https://www.jnnc.com/","https://www.jnnc.com/live","https://www.jnnc.com/zhibo","https://live.jnnc.com/","https://tv.jnnc.com/","https://zb.jnnc.com/","https://www.jnnc.com/tv"];
(async function(){
 for(const u of urls){
  try{ const r=await fetch(u,{headers:H,redirect:"follow"}); const t=await r.text();
   const m8=Array.from(t.matchAll(/([^"'\s<>]*(?:m3u8|flv)[^"'\s<>]*)/g)).map(function(x){return x[1]});
   const liveLinks=Array.from(t.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([^<]{0,16})<\/a>/g)).filter(function(x){return /直播|点播|频道/.test(x[2]);}).map(function(x){return x[2]+"->"+x[1];});
   console.log(u+" => "+r.status+" len="+t.length+" m3u8="+(m8.length?m8.slice(0,3).join(" | "):"无")+" 直播链="+(liveLinks.slice(0,5).join(" ; ")||"无"));
  }catch(e){ console.log(u+" FAIL "+e.message.slice(0,50)); }
 }
})();