const H={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36","Accept":"text/html,*/*","Referer":"https://www.jnnc.com/"};
(async function(){
 const r=await fetch("https://www.jnnc.com/live",{headers:H}); const t=await r.text();
 const lines=t.split(/\r?\n/);
 lines.forEach(function(l,i){ if(/m3u8|iframe|player|ajax|api|stream|live\//i.test(l)&&l.length<500) console.log(i+": "+l.trim()); });
})();