const H={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"};
(async function(){
 const r=await fetch("http://www.dezhoutv.com/",{headers:H}); const t=await r.text();
 console.log("status="+r.status+" len="+t.length);
 console.log("title="+((t.match(/<title>([^<]*)<\/title>/i)||[,""])[1]));
 const m8=Array.from(t.matchAll(/([^"'\s<>]*(?:m3u8|flv)[^"'\s<>]*)/g)).map(function(x){return x[1]});
 console.log("m3u8: "+(m8.length?Array.from(new Set(m8)).slice(0,5).join(" | "):"无"));
 const links=Array.from(t.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([^<]{0,14})<\/a>/g)).filter(function(x){return /直播|频道|节目/.test(x[2]);}).map(function(x){return x[2].trim()+" -> "+x[1];});
 console.log("链接: "+(links.slice(0,12).join(" ; ")||"无"));
 const ifr=Array.from(t.matchAll(/<iframe[^>]+src=["']([^"']+)["']/g)).map(function(x){return x[1]});
 console.log("iframe: "+(ifr.slice(0,6).join(" | ")||"无"));
})();