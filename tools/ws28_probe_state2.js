const http=require('http');
function getJson(){return new Promise(res=>http.get('http://127.0.0.1:9229/json',r=>{let c='';r.on('data',d=>c+=d);r.on('end',()=>res(JSON.parse(c)))}));}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const pages=await getJson();
  const ws=new WebSocket(pages[0].webSocketDebuggerUrl);
  let id=0;const pending={};const logs=[];
  ws.onmessage=ev=>{const m=JSON.parse(ev.data);if(m.method==='Log.entryAdded')logs.push(m.params.entry.text||m.params.entry.args.map(a=>a.value||a.description).join(' '));if(pending[m.id]){pending[m.id](m);delete pending[m.id];}};
  await new Promise(r=>ws.onopen=r);
  function send(method,params){return new Promise((res,rej)=>{const i=++id;const t=setTimeout(()=>{delete pending[i];rej(new Error('cdp timeout'))},15000);pending[i]=m=>{clearTimeout(t);res(m)};ws.send(JSON.stringify({id:i,method,params:params||{}}));});}
  await send('Runtime.enable');await send('Log.enable');
  const expr=`(()=>{const v=video;const out={trOrig:(trOrig||'').slice(0,70),screen:S.screen,cur:S.cur,trReb:S._trRebuilt,rs:v.readyState,w:v.videoWidth,src:(v.src||'').slice(0,70),ct:v.currentTime,playing:!v.paused,err:(document.querySelector('#spinner .err')||{}).textContent||''};if(hls){out.levels=hls.levels?hls.levels.length:-1;out.loading=hls.loading?true:false;out.url=hls.url?hls.url.slice(0,70):''}else{out.hls=null}return JSON.stringify(out)})()`;
  const s=await send('Runtime.evaluate',{expression:expr,returnByValue:true});
  console.log('STATE',s.result.result.value||JSON.stringify(s.result));
  await sleep(500);
  console.log('LOGS',JSON.stringify(logs.slice(-15),null,1));
  ws.close();
})().catch(e=>console.error(e.message));
