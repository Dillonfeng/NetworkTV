// 复现经典IP花屏：触发 play(idx)，截图主窗口 + CNTV webview，抓两边日志
const http=require('http'),fs=require('fs');
const WebSocket=require('ws');
const port=9225;
const idx=process.argv[2]||'995';
function tabs(){return new Promise((res,rej)=>{http.get('http://127.0.0.1:'+port+'/json',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function cdp(ws,method,params){return new Promise((res,rej)=>{const id=Math.random().toString(36).slice(2);ws.send(JSON.stringify({id,method,params:params||{}}));const h=m=>{try{const j=JSON.parse(m);if(j.id===id){ws.off('message',h);res(j.result||j)}}catch(e){}};const to=setTimeout(()=>{ws.off('message',h);rej(new Error('cdp timeout '+method))},8000);ws.on('message',m=>{try{const j=JSON.parse(m);if(j.id===id){clearTimeout(to);ws.off('message',h);res(j.result||j)}}catch(e){}})})}
(async()=>{
  const list=await tabs();
  const page=list.find(x=>x.type==='page');
  if(!page){console.log('no page');process.exit(1)}
  const ws=new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r=>ws.on('open',r));
  await cdp(ws,'Runtime.enable');await cdp(ws,'Page.enable');await cdp(ws,'Log.enable');
  const logs=[];
  ws.on('message',m=>{try{const j=JSON.parse(m);
    if(j.method==='Runtime.consoleAPICalled')logs.push(j.params.args.map(a=>a.value!==undefined?String(a.value):(a.description||'')).join(' '));
    if(j.method==='Log.entryAdded')logs.push('[LOG] '+j.params.entry.text);
  }catch(e){}});
  await cdp(ws,'Runtime.evaluate',{expression:'play('+idx+')',awaitPromise:true,returnByValue:true});
  console.log('triggered play('+idx+'), waiting 24s...');
  await new Promise(r=>setTimeout(r,24000));
  const st=await cdp(ws,'Runtime.evaluate',{expression:'JSON.stringify({cur:S.cur,name:CH[S.cur]&&CH[S.cur][0],cntvMode:S.cntvMode,offMode:S.offMode,playStarted:S.playStarted,screen:S.screen,srcIdx:S.srcIdx,vw:(function(){var w=document.querySelector("webview");return w?{src:(w.src||"").slice(0,90),opacity:w.style.opacity,display:w.style.display}:null})(),vidW:video.videoWidth,vidH:video.videoHeight,vidReady:video.readyState,vidErr:video.error&&video.error.code})',returnByValue:true});
  console.log('=== MAIN STATE ===');
  console.log(JSON.stringify(st.result&&st.result.value,null,1));
  console.log('=== MAIN LOGS ===');
  logs.forEach(l=>console.log(l));
  // 主窗口截图
  try{const shot=await cdp(ws,'Page.captureScreenshot',{format:'png'});if(shot&&shot.data){fs.writeFileSync('tools/_shot_main.png',Buffer.from(shot.data,'base64'));console.log('main screenshot -> tools/_shot_main.png')}}catch(e){console.log('main shot err',e.message)}
  // 找 webview target
  const list2=await tabs();
  console.log('=== TARGETS ===');
  list2.forEach(x=>console.log(x.type,(x.url||'').slice(0,90)));
  const wv=list2.find(x=>/cntv|networktv|h5e|h5vod/.test(x.url||''));
  if(wv){
    const wvws=new WebSocket(wv.webSocketDebuggerUrl);
    await new Promise(r=>wvws.on('open',r));
    await cdp(wvws,'Runtime.enable');await cdp(wvws,'Page.enable');await cdp(wvws,'Log.enable');
    const wvlogs=[];
    wvws.on('message',m=>{try{const j=JSON.parse(m);
      if(j.method==='Runtime.consoleAPICalled')wvlogs.push(j.params.args.map(a=>a.value!==undefined?String(a.value):(a.description||'')).join(' '));
      if(j.method==='Log.entryAdded')wvlogs.push('[LOG] '+(j.params.entry.level||'')+' '+(j.params.entry.text||''));
    }catch(e){}});
    await new Promise(r=>setTimeout(r,2500));
    try{const shot=await cdp(wvws,'Page.captureScreenshot',{format:'png'});if(shot&&shot.data){fs.writeFileSync('tools/_shot_classic.png',Buffer.from(shot.data,'base64'));console.log('webview screenshot -> tools/_shot_classic.png')}}catch(e){console.log('wv shot err',e.message)}
    const wvst=await cdp(wvws,'Runtime.evaluate',{expression:'JSON.stringify({title:document.title,url:location.href.slice(0,100),vid:(function(){var v=document.querySelector("video");return v?{w:v.videoWidth,h:v.videoHeight,ready:v.readyState,paused:v.paused,curSrc:(v.currentSrc||"").slice(0,100),err:v.error&&v.error.code,errMsg:v.error&&v.error.message}:null})(),bodyText:(document.body&&document.body.innerText||"").slice(0,200)})',returnByValue:true});
    console.log('=== WEBVIEW STATE ===');
    console.log(JSON.stringify(wvst.result&&wvst.result.value,null,1));
    console.log('=== WEBVIEW LOGS ===');
    wvlogs.forEach(l=>console.log(l));
  }else{console.log('NO cntv webview target found')}
  process.exit(0);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
