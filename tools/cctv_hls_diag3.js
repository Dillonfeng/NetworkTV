const http=require('http');
function list(){return new Promise(r=>http.get('http://127.0.0.1:9230/json/list',res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))}))}
(async()=>{
  const t=(await list()).filter(x=>x.type==='page')[0];
  const ws=new WebSocket(t.webSocketDebuggerUrl);
  let id=0,pend={};
  ws.onmessage=e=>{const o=JSON.parse(e.data);if(o.id&&pend[o.id]){pend[o.id](o);delete pend[o.id]}};
  await new Promise(r=>ws.onopen=r);
  const send=(m,p)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method:m,params:p}))});
  const expr=`(async()=>{
    var v=window.__dv||document.createElement('video'); window.__dv=v; v.muted=true; document.body.appendChild(v); v.pause();
    if(window.__dh){try{window.__dh.destroy()}catch(e){}}
    var errs=[]; var h=(typeof newHls==='function')?newHls():new Hls({enableWorker:false});
    window.__dh=h;
    h.on(Hls.Events.ERROR,function(e,d){errs.push((d.fatal?'F:':'')+d.type+'/'+d.details)});
    h.on(Hls.Events.BUFFER_APPENDED,function(){errs.push('BA')});
    h.on(Hls.Events.LEVEL_LOADED,function(e,d){errs.push('LV:'+(d.level)+':'+(d.details&&d.details.fragments.length))});
    var raw='https://ldocctvwbcdbyte.volcfcdn.com/ldocctvwbcd/cdrmldcctv2_1/index.m3u8?b=200-2100';
    h.loadSource(P(raw)); h.attachMedia(v);
    await new Promise(r=>setTimeout(r,15000));
    var b=v.buffered; var end=b.length?b.end(b.length-1):-1;
    return JSON.stringify({vw:v.videoWidth,ct:Math.round(v.currentTime*10)/10,end:Math.round(end*10)/10,lvl:h.currentLevel,levels:(h.levels||[]).map(function(l){return l.height+'/'+l.bitrate}),errs:errs.slice(-25)});
  })()`;
  const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true});
  console.log(r.result&&r.result.value!==undefined?r.result.value:JSON.stringify(r,null,1));
  ws.close();
})();