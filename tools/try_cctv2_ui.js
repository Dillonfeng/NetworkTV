const http=require('http');
function list(){return new Promise(r=>http.get('http://127.0.0.1:9230/json/list',res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))}))}
(async()=>{
  const t=(await list()).filter(x=>x.type==='page')[0];
  const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0,pend={};
  ws.onmessage=e=>{const o=JSON.parse(e.data);if(o.id&&pend[o.id]){pend[o.id](o);delete pend[o.id]}};
  await new Promise(r=>ws.onopen=r);
  const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
  const ev=async(x)=>{const r=await send('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true,userGesture:true});return r.result&&r.result.value};
  await ev("localStorage.removeItem('ntv_bad')");
  await ev("location.reload()");
  await new Promise(r=>setTimeout(r,8000));
  console.log('idx=',await ev("CH.findIndex(function(c){return c[0]==='CCTV-2'})"));
  await ev("playReal(CH.findIndex(function(c){return c[0]==='CCTV-2'}))");
  await new Promise(r=>setTimeout(r,35000));
  console.log(await ev("JSON.stringify({vw:video.videoWidth,vh:video.videoHeight,ct:Math.round(video.currentTime*10)/10,buf:(function(){var b=video.buffered;return b.length?Math.round((b.end(b.length-1)-video.currentTime)*10)/10:-1})(),src:(S.srcs&&S.srcs[S.srcIdx]||'').slice(0,60),mode:S.trMode,drop:0})"));
  ws.close();
})();