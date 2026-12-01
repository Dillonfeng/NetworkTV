const http=require('http');
function getJson(){return new Promise(res=>http.get('http://127.0.0.1:9229/json',r=>{let c='';r.on('data',d=>c+=d);r.on('end',()=>res(JSON.parse(c)))}));}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const pages=await getJson();
  const ws=new WebSocket(pages[0].webSocketDebuggerUrl);
  let id=0;const pending={};const reqs={};const fails=[];
  ws.onmessage=ev=>{const m=JSON.parse(ev.data);
    if(m.method==='Network.requestWillBeSent'){reqs[m.params.requestId]=m.params.request.url;}
    if(m.method==='Network.responseReceived'){const r=m.params.response;if(r.status>=400)fails.push(r.status+' '+reqs[m.params.requestId]+' '+r.url);}
    if(m.method==='Network.loadingFailed'){fails.push('ERR '+reqs[m.params.requestId]);}
    if(pending[m.id]){pending[m.id](m);delete pending[m.id];}};
  await new Promise(r=>ws.onopen=r);
  function send(method,params){return new Promise((res,rej)=>{const i=++id;const t=setTimeout(()=>{delete pending[i];rej(new Error('cdp timeout'))},15000);pending[i]=m=>{clearTimeout(t);res(m)};ws.send(JSON.stringify({id:i,method,params:params||{}}));});}
  await send('Runtime.enable');await send('Network.enable');
  await send('Runtime.evaluate',{expression:`stopTranscode();play(83)`,returnByValue:true});
  await sleep(18000);
  const expr=`(()=>{const v=video;return JSON.stringify({rs:v.readyState,w:v.videoWidth,src:(v.src||'').slice(0,80),hls:hls?(hls.levels?hls.levels.length:'na'):null,trOrig:(trOrig||'').slice(0,50),err:(document.querySelector('#spinner .err')||{}).textContent||''})})()`;
  const s=await send('Runtime.evaluate',{expression:expr,returnByValue:true});
  console.log('STATE',s.result.result.value);
  console.log('FAILS:\n'+fails.join('\n'));
  ws.close();
})().catch(e=>console.error(e.message));
