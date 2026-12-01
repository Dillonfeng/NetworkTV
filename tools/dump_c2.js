const http=require('http');
function list(){return new Promise(r=>http.get('http://127.0.0.1:9230/json/list',res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))}))}
(async()=>{
  const t=(await list()).filter(x=>x.type==='page')[0];
  const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0,pend={};
  ws.onmessage=e=>{const o=JSON.parse(e.data);if(o.id&&pend[o.id]){pend[o.id](o);delete pend[o.id]}};
  await new Promise(r=>ws.onopen=r);
  const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
  const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,returnByValue:true});return r.result&&r.result.result?r.result.result.value:JSON.stringify(r.result)};
  console.log(await ev("JSON.stringify(CH[99].slice(0,2).concat([String(CH[99][5]).split('|')]))"));
  console.log('S=',await ev("JSON.stringify({idx:S.srcIdx,srcs:(S.srcs||[]).slice(0,4),tr:S.trMode,cur:S.cur})"));
  ws.close();
})();