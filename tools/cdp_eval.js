const target=process.argv[2]; const waitMs=parseInt(process.argv[3]||"25000");
(async function(){
 const r=await fetch("http://127.0.0.1:9333/json/new?about:blank",{method:"PUT"});
 const tab=await r.json();
 const ws=new WebSocket(tab.webSocketDebuggerUrl);
 let id=0; const sends=[];
 const send=function(m,p){ws.send(JSON.stringify({id:++id,method:m,params:p||{}}));};
 const hits=[];
 ws.onopen=function(){
  send("Network.enable"); send("Page.enable"); send("Runtime.enable");
  send("Emulation.setAutoplayAllowed",{allow:true});
  send("Page.navigate",{url:target});
 };
 ws.onmessage=function(ev){
  const m=JSON.parse(ev.data);
  if(m.method==="Network.requestWillBeSent"){ const u=m.params.request.url; if(/m3u8|\.flv|playlist/.test(u)) hits.push(u); }
  if(m.id&&m.result&&m.result.result&&m.result.result.value) console.log("EVAL: "+m.result.result.value);
 };
 setTimeout(function(){
  send("Runtime.evaluate",{expression:"(function(){var o=[];document.querySelectorAll('video,audio,iframe').forEach(function(v){if(v.currentSrc)o.push('cur:'+v.currentSrc);if(v.src)o.push('src:'+v.src);});var s=document.documentElement.innerHTML.match(/https?:[^\"'\\s<>\\\\]*m3u8[^\"'\\s<>\\\\]*/g);if(s)o.push('html:'+s.join(','));return o.join(' || ')})()",returnByValue:true});
 },Math.max(3000,waitMs-6000));
 setTimeout(function(){ console.log("HITS="+hits.length); hits.slice(0,20).forEach(function(h){console.log(h)}); process.exit(0); },waitMs);
})();