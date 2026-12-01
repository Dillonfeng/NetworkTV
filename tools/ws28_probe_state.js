const http=require('http');
function getJson(){return new Promise(res=>http.get('http://127.0.0.1:9229/json',r=>{let c='';r.on('data',d=>c+=d);r.on('end',()=>res(JSON.parse(c)))}));}
(async()=>{
  const pages=await getJson();
  const ws=new WebSocket(pages[0].webSocketDebuggerUrl);
  let id=0;const pending={};
  ws.onmessage=ev=>{const m=JSON.parse(ev.data);if(pending[m.id]){pending[m.id](m);delete pending[m.id];}};
  await new Promise(r=>ws.onopen=r);
  function send(method,params){return new Promise((res,rej)=>{const i=++id;const t=setTimeout(()=>{delete pending[i];rej(new Error('cdp timeout'))},15000);pending[i]=m=>{clearTimeout(t);res(m)};ws.send(JSON.stringify({id:i,method,params:params||{}}));});}
  await send('Runtime.enable');
  const expr=`(()=>{const pick=[83,437,436,438,441,447,940,440,442,443,444,445,446,448,938,939];return JSON.stringify(pick.map(i=>({i,n:CH[i][0],u:(CH[i][5]||'').slice(0,46),tr:needTranscode(CH[i][5]),dead:(CH[i][5]||'').indexOf('dead:')===0})))})()`;
  const s=await send('Runtime.evaluate',{expression:expr,returnByValue:true});
  console.log(s.result.result.value||JSON.stringify(s.result));
  ws.close();
})().catch(e=>console.error(e.message));
