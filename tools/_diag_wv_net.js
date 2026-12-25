// play 后立即抓 webview 早期请求，找 m3u8 地址 + 拿响应体
const http=require('http');
const WebSocket=require('ws');
const port=9225;
function tabs(){return new Promise((res,rej)=>{http.get('http://127.0.0.1:'+port+'/json',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function connect(url){return new Promise((res,rej)=>{const ws=new WebSocket(url);ws.on('open',()=>res(ws));ws.on('error',rej)})}
function call(ws,id,method,params){return new Promise((res,rej)=>{
  const onMsg=m=>{try{const j=JSON.parse(m);if(j.id===id){ws.removeListener('message',onMsg);res(j)}}catch(e){}};
  ws.on('message',onMsg);ws.send(JSON.stringify({id,method,params:params||{}}));
  setTimeout(()=>{ws.removeListener('message',onMsg);rej(new Error('timeout '+method))},10000);
})}
(async()=>{
  const list0=await tabs();
  const page=list0.find(x=>x.type==='page');
  const pws=await connect(page.webSocketDebuggerUrl);
  await call(pws,1,'Runtime.evaluate',{expression:'play(995)',awaitPromise:true});
  pws.close();
  // 立即轮询找 webview
  let wv=null;
  for(let t=0;t<20&&!wv;t++){const l=await tabs();wv=l.find(x=>/cntv|networktv/.test(x.url||''));if(!wv)await new Promise(r=>setTimeout(r,400))}
  if(!wv){console.log('no webview');process.exit(0)}
  const ws=await connect(wv.webSocketDebuggerUrl);
  const reqs=[];const respIds={};
  ws.on('message',m=>{try{const j=JSON.parse(m);
    if(j.method==='Network.requestWillBeSent'){const u=j.params.request.url;reqs.push({id:j.params.requestId,type:j.params.type,url:u})}
    if(j.method==='Network.loadingFinished'&&j.params.requestId){respIds[j.params.requestId]=1}
  }catch(e){}});
  await call(ws,1,'Network.enable');
  console.log('capturing 18s from webview load...');
  await new Promise(r=>setTimeout(r,18000));
  console.log('=== first 45 non-image requests ===');
  let n=0;
  for(const r of reqs){
    if(/\.(png|jpg|jpeg|gif|svg|ico|css|woff|ttf)(\?|$)/i.test(r.url))continue;
    if(n++>=45)break;
    console.log(r.type,r.url.slice(0,170));
  }
  // 找 m3u8 并取响应体
  const m3u8reqs=reqs.filter(r=>/\.m3u8/.test(r.url));
  console.log('=== m3u8 requests: '+m3u8reqs.length+' ===');
  for(const r of m3u8reqs){
    console.log('URL:',r.url.slice(0,170));
    try{const rb=await call(ws,9000+Math.random(),'Network.getResponseBody',{requestId:r.id});console.log('BODY:',(rb.result&&rb.result.body||'').slice(0,600))}catch(e){console.log('body err',e.message)}
  }
  // 在 webview 里查 video 元素（含 iframe）
  try{
    const v=await call(ws,99,'Runtime.evaluate',{expression:'JSON.stringify((function(){var vs=document.querySelectorAll("video");var out=[];vs.forEach(function(v){out.push({w:v.videoWidth,h:v.videoHeight,src:(v.src||"").slice(0,100),cur:(v.currentSrc||"").slice(0,120),ready:v.readyState,paused:v.paused})});var ifr=document.querySelectorAll("iframe");return {videos:out,iframes:Array.from(ifr).map(f=>f.src)}})())',returnByValue:true});
    console.log('=== VIDEO ELEMENTS ===');console.log(JSON.stringify(v.result&&v.result.value,null,1));
  }catch(e){console.log('eval err',e.message)}
  process.exit(0);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
