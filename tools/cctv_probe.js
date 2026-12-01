const ROOT='G:\\Home PC\\NetworkTV';
(async()=>{
 const t=await (await fetch('http://127.0.0.1:9230/json/new?url='+encodeURIComponent('https://tv.cctv.com/live/cctv2/'),{method:'PUT'})).json();
 const ws=new WebSocket(t.webSocketDebuggerUrl);
 const hits=new Map();
 let id=0; const send=(m,p)=>ws.send(JSON.stringify({id:++id,method:m,params:p||{}}));
 await new Promise(r=>ws.onopen=r);
 ws.onmessage=e=>{ const d=JSON.parse(e.data);
   if(d.method==='Network.requestWillBeSent'){ const u=d.params.request.url; if(/\.m3u8|\/live\/|\.ts|\.mp4|flv|api\//i.test(u)) hits.set(u,(hits.get(u)||0)+1); }
   if(d.method==='Network.responseReceived'){ const u=d.params.response.url; if(/\.m3u8|\/live\/|\.ts|\.mp4|flv/i.test(u)) hits.set(u,(hits.get(u)||0)+1); }
 };
 send('Network.enable'); send('Page.enable'); send('Runtime.enable');
 await new Promise(r=>setTimeout(r,35000));
 const list=[...hits.keys()].filter(u=>/\.m3u8|\.mp4|\.flv|\.ts/i.test(u));
 console.log('HITS',list.length);
 list.slice(0,25).forEach(u=>console.log(u));
 await fetch('http://127.0.0.1:9230/json/close/'+t.id);
})();