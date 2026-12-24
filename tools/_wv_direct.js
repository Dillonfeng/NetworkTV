// 直接连 webview CDP target 执行 JS，打印完整结果
const fs=require('fs');
const http=require('http');
const WebSocket=require('ws');
const port=9225;
function tabs(){return new Promise((res,rej)=>{http.get('http://127.0.0.1:'+port+'/json',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function connect(url){return new Promise((res,rej)=>{const ws=new WebSocket(url);ws.on('open',()=>res(ws));ws.on('error',rej)})}
function call(ws,id,method,params){return new Promise((res,rej)=>{const onMsg=m=>{try{const j=JSON.parse(m);if(j.id===id){ws.removeListener('message',onMsg);res(j)}}catch(e){}};ws.on('message',onMsg);ws.send(JSON.stringify({id,method,params:params||{}}));setTimeout(()=>{ws.removeListener('message',onMsg);rej(new Error('timeout '+method))},12000)})}
(async()=>{
  const list=await tabs();
  const wv=list.find(x=>/cntv|networktv/.test(x.url||''));
  if(!wv){console.log('no cntv webview target');process.exit(0)}
  const ws=await connect(wv.webSocketDebuggerUrl);
  await call(ws,1,'Runtime.enable');
  const code=process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):'1+1';
  const r=await call(ws,2,'Runtime.evaluate',{expression:code,returnByValue:true,awaitPromise:true});
  console.log('=== FULL RESULT ===');
  console.log(JSON.stringify(r,null,1).slice(0,2500));
  process.exit(0);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
