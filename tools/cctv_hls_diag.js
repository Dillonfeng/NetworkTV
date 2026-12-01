const http=require('http');
function list(){return new Promise(r=>http.get('http://127.0.0.1:9230/json/list',res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r(JSON.parse(d)))}))}
(async()=>{
  const t=(await list()).filter(x=>x.type==='page')[0];
  const ws=new WebSocket(t.webSocketDebuggerUrl);
  let id=0, pend={};
  ws.onmessage=e=>{const o=JSON.parse(e.data); if(o.id&&pend[o.id]){pend[o.id](o);delete pend[o.id]}};
  await new Promise(r=>ws.onopen=r);
  const send=(method,params)=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
  const expr=`(async()=>{
    if(!window.__dv){window.__dv=document.createElement('video');window.__dv.muted=true;window.__dv.style.cssText='position:fixed;right:0;bottom:0;width:320px;z-index:9999';document.body.appendChild(window.__dv);}
    var v=window.__dv; var errs=[];
    if(window.__dh){try{window.__dh.destroy()}catch(e){}}
    v.pause();
    var h=new Hls({enableWorker:true});
    window.__dh=h;
    h.on(Hls.Events.ERROR,function(e,d){errs.push(d.fatal?(d.fatal+'/'+d.type+'/'+d.details):(d.type+'/'+d.details));});
    ['MANIFEST_PARSED','LEVEL_LOADED','FRAG_LOADED','BUFFER_APPENDED','MEDIA_ATTACHED'].forEach(function(n){ h.on(Hls.Events[n],function(){errs.push('EV:'+n)}); });
    var src='http://127.0.0.1:8321/proxy?u='+encodeURIComponent('https://ldocctvwbcdbyte.volcfcdn.com/ldocctvwbcd/cdrmldcctv2_1/index.m3u8?BR=td');
    h.loadSource(src); h.attachMedia(v);
    await new Promise(r=>setTimeout(r,14000));
    var b=v.buffered; var end=b.length?b.end(b.length-1):-1;
    return JSON.stringify({vw:v.videoWidth,vh:v.videoHeight,ct:Math.round(v.currentTime*10)/10,end:Math.round(end*10)/10,rs:v.readyState,errs:errs.slice(-30),lvl:(h.levels||[]).length});
  })()`;
  const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true});
  console.log(r.result&&r.result.value!==undefined?r.result.value:JSON.stringify(r,null,1));
  ws.close();
})();