const http = require('http');
const WebSocket = require('ws');
const URL_T = process.argv[2];
const SECS = parseInt(process.argv[3] || '40', 10);
function getJson(path){return new Promise((res,rej)=>{http.get({host:'127.0.0.1',port:9222,path},r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){res(null)}})}).on('error',rej)})}
(async()=>{
  const list=await getJson('/json/list');
  const tgt=(list||[]).find(t=>t.type==='webview'&&t.url==='about:blank')||(list||[]).find(t=>t.type==='webview');
  const ws=new WebSocket(tgt.webSocketDebuggerUrl,{perMessageDeflate:false,maxPayload:80*1024*1024});
  let id=0;const pend=new Map();const m3u8=[];const tsStat={ok:0,fail:0};const codes={};
  const send=(m,p)=>new Promise(res=>{const i=++id;pend.set(i,res);ws.send(JSON.stringify({id:i,method:m,params:p||{}}))});
  ws.on('message',raw=>{
    const m=JSON.parse(raw);
    if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);return;}
    if(m.method==='Network.responseReceived'){
      const u=m.params.response.url,s=m.params.response.status;
      if(/\.m3u8/i.test(u)){ if(m3u8.length<4) m3u8.push({rid:m.params.requestId,url:u,status:s}); codes[u.substring(0,90)]=s; }
      if(/\.ts(\?|$)/i.test(u)){ s>=200&&s<400?tsStat.ok++:tsStat.fail++; }
    }
    if(m.method==='Network.loadingFailed'){ const u=m.params.url||''; }
  });
  await new Promise(r=>ws.on('open',r));
  await send('Network.enable');await send('Page.enable');
  await send('Page.navigate',{url:URL_T});
  await new Promise(r=>setTimeout(r,SECS*0+r.setTimeout===undefined?0:0));
  await new Promise(r=>setTimeout(r,SECS*1000));
  console.log('=== m3u8 响应 ===');
  for(const x of m3u8){
    console.log('status='+x.status+'  '+x.url.substring(0,200));
    try{ const b=await send('Network.getResponseBody',{requestId:x.rid});
      if(b&&b.body){ const t=b.base64?Buffer.from(b.body,'base64').toString('utf8'):b.body; console.log('--- body('+t.length+') ---'); console.log(t.substring(0,700)); }
    }catch(e){ console.log('  body 取不到: '+e.message); }
  }
  console.log('=== ts 分片: ok='+tsStat.ok+' fail='+tsStat.fail+' ===');
  try{await send('Page.navigate',{url:'about:blank'})}catch(e){}
  process.exit(0);
})();