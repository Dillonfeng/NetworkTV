const target=process.argv[2];
const waitMs=parseInt(process.argv[3]||'20000');
const filter=new RegExp(process.argv[4]||'m3u8');
(async()=>{
  const r=await fetch('http://127.0.0.1:9333/json/new?about:blank',{method:'PUT'});
  const tab=await r.json();
  const ws=new WebSocket(tab.webSocketDebuggerUrl);
  const hits=[]; let id=0;
  const send=(method,params)=>ws.send(JSON.stringify({id:++id,method,params:params||{}}));
  ws.onopen=()=>{
    send('Network.enable'); send('Page.enable');
    send('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'});
    setTimeout(()=>send('Page.navigate',{url:target}),700);
  };
  ws.onmessage=(ev)=>{
    const m=JSON.parse(ev.data);
    if(m.method==='Network.requestWillBeSent'){ const u=m.params.request.url; if(filter.test(u)) hits.push(u); }
  };
  setTimeout(()=>{ console.log('HITS='+hits.length); hits.forEach(h=>console.log(h)); process.exit(0); }, waitMs);
})();