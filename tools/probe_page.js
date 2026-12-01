const http=require('http');
function list(){return new Promise(r=>http.get('http://127.0.0.1:9230/json/list',res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))}))}
(async()=>{
  const t=(await list()).filter(x=>x.type==='page')[0];
  console.log('url=',t.url);
  const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0,pend={};
  ws.onmessage=e=>{const o=JSON.parse(e.data);if(o.id&&pend[o.id]){pend[o.id](o);delete pend[o.id]}};
  await new Promise(r=>ws.onopen=r);
  const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
  const r=await send('Runtime.evaluate',{expression:"JSON.stringify({ch:typeof CH,n:typeof CH!=='undefined'?CH.length:0,pr:typeof playReal,ready:document.readyState,vs:typeof video})",returnByValue:true});
  console.log(JSON.stringify(r));
  ws.close();
})();