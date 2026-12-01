const http = require('http');
function getJson(){return new Promise(res=>http.get('http://127.0.0.1:9229/json',r=>{let c='';r.on('data',d=>c+=d);r.on('end',()=>res(JSON.parse(c)))}))}
(async()=>{
  const pages=await getJson();
  const ws=new WebSocket(pages[0].webSocketDebuggerUrl);
  let id=0;const pending={};
  ws.onmessage=ev=>{const m=JSON.parse(ev.data);if(pending[m.id]){pending[m.id](m);delete pending[m.id]}};
  await new Promise(r=>ws.onopen=r);
  function send(method,params){return new Promise((res,rej)=>{const i=++id;const t=setTimeout(()=>{delete pending[i];rej(new Error('timeout'))},8000);pending[i]=m=>{clearTimeout(t);res(m)};ws.send(JSON.stringify({id:i,method,params:params||{}}))})}
  await send('Runtime.enable');
  const expr=`JSON.stringify({hevcOk:_hevcOk,hvc1:video.canPlayType('video/mp4; codecs="hvc1"'),hev1:video.canPlayType('video/mp4; codecs="hev1"'),avc1:video.canPlayType('video/mp4; codecs="avc1.42E01E"'),hw:(navigator.hardwareConcurrency||'?')})`;
  const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true});
  console.log(r.result.result.value);
  ws.close();
})().catch(e=>console.error(e.message));
