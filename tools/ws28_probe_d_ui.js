const http=require('http');
function getJson(){return new Promise(res=>http.get('http://127.0.0.1:9229/json',r=>{let c='';r.on('data',d=>c+=d);r.on('end',()=>res(JSON.parse(c)))}));}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const pages=await getJson();
  const ws=new WebSocket(pages[0].webSocketDebuggerUrl);
  let id=0;const pending={};
  ws.onmessage=ev=>{const m=JSON.parse(ev.data);if(pending[m.id]){pending[m.id](m);delete pending[m.id];}};
  await new Promise(r=>ws.onopen=r);
  function send(method,params){return new Promise((res,rej)=>{const i=++id;const t=setTimeout(()=>{delete pending[i];rej(new Error('cdp timeout'))},15000);pending[i]=m=>{clearTimeout(t);res(m)};ws.send(JSON.stringify({id:i,method,params:params||{}}));});}
  await send('Runtime.enable');
  await send('Runtime.evaluate',{expression:`play(440)`,returnByValue:true});
  await sleep(1200);
  const expr=`(()=>{const v=video;const err=(document.querySelector('#spinner .err')||{}).textContent||'';const card=document.querySelector('.card.dead');return JSON.stringify({playStarted:S.playStarted,rs:v.readyState,w:v.videoWidth,ct:v.currentTime,err:err.trim(),deadCards:document.querySelectorAll('.card.dead').length})})()`;
  const s=await send('Runtime.evaluate',{expression:expr,returnByValue:true});
  console.log(s.result.result.value||JSON.stringify(s.result));
  ws.close();
})().catch(e=>console.error(e.message));
