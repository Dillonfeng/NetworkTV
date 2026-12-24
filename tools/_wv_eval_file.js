// 在主 page 的 webview 里执行指定 JS 文件，返回结果（避免命令行转义）
const fs=require('fs');
const http=require('http');
const WebSocket=require('ws');
const port=9225;
const file=process.argv[2];
if(!file){console.log('usage: node _wv_eval_file.js <jsfile>');process.exit(1)}
const code=fs.readFileSync(file,'utf8');
function tabs(){return new Promise((res,rej)=>{http.get('http://127.0.0.1:'+port+'/json',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
function connect(url){return new Promise((res,rej)=>{const ws=new WebSocket(url);ws.on('open',()=>res(ws));ws.on('error',rej)})}
function call(ws,id,method,params){return new Promise((res,rej)=>{const onMsg=m=>{try{const j=JSON.parse(m);if(j.id===id){ws.removeListener('message',onMsg);res(j)}}catch(e){}};ws.on('message',onMsg);ws.send(JSON.stringify({id,method,params:params||{}}));setTimeout(()=>{ws.removeListener('message',onMsg);rej(new Error('timeout'))},12000)})}
(async()=>{
  const list=await tabs();
  const page=list.find(x=>x.type==='page');
  const ws=await connect(page.webSocketDebuggerUrl);
  await call(ws,1,'Runtime.enable');
  const expr='new Promise(function(res,rej){var w=document.getElementById("offv");if(!w){res("NO_WEBVIEW");return}w.executeJavaScript('+JSON.stringify(code)+').then(function(x){res(x)}).catch(function(e){res("ERR "+(e&&e.message))})})';
  const r=await call(ws,2,'Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});
  console.log('=== RESULT ===');
  console.log(r.result&&r.result.value);
  process.exit(0);
})().catch(e=>{console.error('FATAL',e);process.exit(1)});
