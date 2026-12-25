const http=require('http'),fs=require('fs'),WebSocket=require('ws');
function getJson(p){return new Promise((r,j)=>{http.get({host:'127.0.0.1',port:9222,path:p},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>{try{r(JSON.parse(d))}catch(e){r(null)}})}).on('error',j)})}
(async()=>{
  const l=await getJson('/json/list');
  const t=(l||[]).find(x=>x.type==='page');
  const ws=new WebSocket(t.webSocketDebuggerUrl,{perMessageDeflate:false,maxPayload:80*1024*1024});
  let id=0;const p=new Map();
  const send=(m,q)=>new Promise(r=>{const i=++id;p.set(i,r);ws.send(JSON.stringify({id:i,method:m,params:q||{}}))});
  ws.on('message',raw=>{const m=JSON.parse(raw);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}});
  await new Promise(r=>ws.on('open',r));
  const r=await send('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(process.argv[2]||'shot.png',Buffer.from(r.data,'base64'));
  console.log('saved '+process.argv[2]);
  process.exit(0);
})();