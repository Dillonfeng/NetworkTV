const http = require('http');
const WebSocket = require('ws');
const URL_T = process.argv[2];
const SECS = parseInt(process.argv[3] || '40', 10);
function getJson(path){return new Promise((res,rej)=>{http.get({host:'127.0.0.1',port:9222,path},r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){res(null)}})}).on('error',rej)})}
(async()=>{
  const list=await getJson('/json/list');
  const tgt=(list||[]).find(t=>t.type==='webview');
  console.log('# target '+tgt.id+' url='+tgt.url);
  const ws=new WebSocket(tgt.webSocketDebuggerUrl,{perMessageDeflate:false,maxPayload:80*1024*1024});
  let id=0;const pend=new Map();const reqs=new Map();
  const send=(m,p)=>new Promise(res=>{const i=++id;pend.set(i,res);ws.send(JSON.stringify({id:i,method:m,params:p||{}}))});
  ws.on('message',raw=>{
    const m=JSON.parse(raw);
    if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);return;}
    const u=(m.params&&(m.params.request&&m.params.request.url||m.params.response&&m.params.response.url||m.params.url))||'';
    if(m.method==='Network.requestWillBeSent'&&/m3u8|quehuamvc/i.test(u)){reqs.set(m.params.requestId,u);console.log('[SEND] '+u.substring(0,220));}
    if(m.method==='Network.responseReceived'&&/m3u8/i.test(u)) console.log('[RESP '+m.params.response.status+'] '+u.substring(0,220));
    if(m.method==='Network.loadingFailed'&&reqs.has(m.params.requestId)) console.log('[FAIL '+m.params.errorText+' blocked='+(m.params.blockedReason||'-')+'] '+reqs.get(m.params.requestId).substring(0,180));
  });
  await new Promise(r=>ws.on('open',r));
  await send('Network.enable');await send('Page.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
  await send('Page.navigate',{url:'about:blank'});
  await new Promise(r=>setTimeout(r,800));
  await send('Page.navigate',{url:URL_T});
  await new Promise(r=>setTimeout(r,SECS*1000));
  console.log('--- 结束 ---');
  try{await send('Page.navigate',{url:'about:blank'})}catch(e){}
  process.exit(0);
})();