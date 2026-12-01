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
    var v=window.__dv||document.createElement('video'); window.__dv=v; v.muted=true; document.body.appendChild(v);
    if(window.__dh){try{window.__dh.destroy()}catch(e){}}
    var errs=[]; var h=new Hls({enableWorker:false, lowLatencyMode:false});
    window.__dh=h;
    h.on(Hls.Events.ERROR,function(e,d){errs.push((d.fatal?'F:':'')+d.type+'/'+d.details+(d.reason?'/'+d.reason:''))});
    h.on(Hls.Events.MANIFEST_PARSED,function(){errs.push('MP')});
    h.on(Hls.Events.BUFFER_APPENDED,function(){errs.push('BA')});
    var src='http://127.0.0.1:8321/proxy?u='+encodeURIComponent('https://ldocctvwbcdbyte.volcfcdn.com/ldocctvwbcd/cdrmldcctv2_1/index.m3u8?b=200-2100');
    h.loadSource(src); h.attachMedia(v);
    await new Promise(r=>setTimeout(r,14000));
    var lv=h.levels[0]||{}; var det=lv.details;
    var b=v.buffered; var end=b.length?b.end(b.length-1):-1;
    var sup=[];
    ['video/mp4;codecs="avc1.64001f,mp4a.40.2"','video/mp4;codecs="avc1.4d401f,mp4a.40.2"','video/mp4;codecs="avc1.640028,mp4a.40.2"','video/mp4;codecs="hvc1.1.6.L93.B0"','video/mp2t;codecs="avc1.64001f,mp4a.40.2"'].forEach(function(c){sup.push(c+' => '+MediaSource.isTypeSupported(c))});
    return JSON.stringify({vw:v.videoWidth,ct:Math.round(v.currentTime*10)/10,end:Math.round(end*10)/10,codec:lv.codecSet||null,attrs:lv.attrs||null,frags:det?det.fragments.length:null,errs:errs.slice(-20),sup:sup});
  })()`;
  const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true,userGesture:true});
  console.log(r.result&&r.result.value!==undefined?r.result.value:JSON.stringify(r,null,1));
  ws.close();
})();