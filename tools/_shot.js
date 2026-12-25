// 截取 webview 当前画面，保存为 tools/_shot.png
const fs=require('fs');
const http=require('http');
const WebSocket=require('ws');
const port=9225;
function tabs(){return new Promise((res,rej)=>{http.get('http://127.0.0.1:'+port+'/json',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function connect(url){return new Promise((res,rej)=>{const ws=new WebSocket(url);ws.on('open',()=>res(ws));ws.on('error',rej)})}
function call(ws,id,method,params){return new Promise((res,rej)=>{const onMsg=m=>{try{const j=JSON.parse(m);if(j.id===id){ws.removeListener('message',onMsg);res(j)}}catch(e){}};ws.on('message',onMsg);ws.send(JSON.stringify({id,method,params:params||{}}));setTimeout(()=>{ws.removeListener('message',onMsg);rej(new Error('timeout '+method))},15000)})}
(async()=>{
  const list=await tabs();
  const wv=list.find(x=>/cntv|networktv/.test(x.url||'')) || list.find(x=>x.type==='page');
  if(!wv){console.log('no target');process.exit(1)}
  console.log('target:', wv.type, wv.url);
  const ws=await connect(wv.webSocketDebuggerUrl);
  await call(ws,1,'Page.enable');
  try{ await call(ws,2,'Page.bringToFront'); }catch(e){}
  const r=await call(ws,3,'Page.captureScreenshot',{format:'png'});
  const out=process.argv[2]||'tools/_shot.png';
  if(r.result&&r.result.data){ fs.writeFileSync(out, Buffer.from(r.result.data,'base64')); console.log('saved',out, Buffer.from(r.result.data,'base64').length,'bytes'); }
  else { console.log('no data', JSON.stringify(r).slice(0,300)); }
  process.exit(0);
})().catch(e=>{console.error('FATAL',e.message);process.exit(1)});
