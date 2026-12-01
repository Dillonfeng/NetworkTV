(async()=>{
 const list=await (await fetch('http://127.0.0.1:9230/json/list')).json();
 const pg=list.find(t=>t.type==='page');
 if(!pg){console.log('no page');return;}
 const orig=pg.url;
 const ws=new WebSocket(pg.webSocketDebuggerUrl);
 let id=0; const send=(m,p)=>ws.send(JSON.stringify({id:++id,method:m,params:p||{}}));
 const hits=new Map();
 await new Promise(r=>ws.onopen=r);
 ws.onmessage=e=>{const d=JSON.parse(e.data);
  if(d.method==='Network.requestWillBeSent'){const u=d.params.request.url; if(/\.m3u8|\.mp4|\.flv|\/live\/|api\//i.test(u)) hits.set(u,1);}
  else if(d.method==='Network.responseReceived'){const u=d.params.response.url; if(/\.m3u8|\.mp4|\.flv/i.test(u)) hits.set(u,1);}
 };
 send('Network.enable'); send('Page.enable');
 send('Page.navigate',{url:'https://tv.cctv.com/live/cctv2/'});
 await new Promise(r=>setTimeout(r,45000));
 const media=[...hits.keys()].filter(u=>/\.m3u8|\.mp4|\.flv/i.test(u));
 console.log('MEDIA',media.length); media.slice(0,20).forEach(u=>console.log(u));
 const api=[...hits.keys()].filter(u=>/api\//i.test(u));
 console.log('API',api.length); api.slice(0,10).forEach(u=>console.log(u));
 console.log('ORIG',orig);
})();