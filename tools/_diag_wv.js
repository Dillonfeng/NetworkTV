// 连接指定 CDP target，截图 + 读 video 状态 + 抓日志
const http=require('http'),fs=require('fs');
const WebSocket=require('ws');
const port=9225;
function tabs(){return new Promise((res,rej)=>{http.get('http://127.0.0.1:'+port+'/json',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function connect(url){return new Promise((res,rej)=>{const ws=new WebSocket(url);ws.on('open',()=>res(ws));ws.on('error',rej)})}
function call(ws,id,method,params){return new Promise((res,rej)=>{
  const onMsg=m=>{try{const j=JSON.parse(m);if(j.id===id){ws.removeListener('message',onMsg);res(j)}}catch(e){}};
  ws.on('message',onMsg);
  ws.send(JSON.stringify({id,method,params:params||{}}));
  setTimeout(()=>{ws.removeListener('message',onMsg);rej(new Error('timeout '+method))},10000);
})}
(async()=>{
  const list=await tabs();
  console.log('=== TARGETS ===');
  list.forEach(x=>console.log(x.type,'|',(x.url||'').slice(0,100)));
  const wv=list.find(x=>/cntv|networktv/.test(x.url||''));
  if(!wv){console.log('no cntv webview target');process.exit(0)}
  const ws=await connect(wv.webSocketDebuggerUrl);
  const logs=[];
  ws.on('message',m=>{try{const j=JSON.parse(m);
    if(j.method==='Runtime.consoleAPICalled')logs.push('C '+j.params.args.map(a=>a.value!==undefined?String(a.value):a.description).join(' '));
    else if(j.method==='Log.entryAdded')logs.push('L '+(j.params.entry.level||'')+' '+(j.params.entry.text||''));
    else if(j.method==='Runtime.exceptionThrown')logs.push('EXC '+(j.params.exceptionDetails&&j.params.exceptionDetails.text));
  }catch(e){}});
  await call(ws,1,'Runtime.enable');await call(ws,2,'Page.enable');await call(ws,3,'Log.enable');
  await new Promise(r=>setTimeout(r,2000));
  const r=await call(ws,4,'Runtime.evaluate',{expression:'JSON.stringify({title:document.title,url:location.href.slice(0,110),vid:(function(){var v=document.querySelector("video");if(!v)return null;return{w:v.videoWidth,h:v.videoHeight,ready:v.readyState,paused:v.paused,cur:(v.currentSrc||"").slice(0,120),errCode:v.error&&v.error.code}})(),html:(document.body&&document.body.innerHTML||"").slice(0,400)})',returnByValue:true});
  console.log('=== WV STATE ===');
  console.log(JSON.stringify(r.result&&r.result.value,null,1));
  console.log('=== WV LOGS (last 50) ===');
  logs.slice(-50).forEach(l=>console.log(l));
  try{
    await call(ws,5,'Page.bringToFront');
    const shot=await call(ws,6,'Page.captureScreenshot',{format:'png'});
    if(shot&&shot.result&&shot.result.data){fs.writeFileSync('tools/_shot_classic.png',Buffer.from(shot.result.data,'base64'));console.log('screenshot -> tools/_shot_classic.png')}
  }catch(e){console.log('shot failed:',e.message)}
  process.exit(0);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
