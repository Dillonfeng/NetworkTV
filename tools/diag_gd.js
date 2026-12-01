const http=require('http'), fs=require('fs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const getJson=p=>new Promise(res=>http.get('http://127.0.0.1:'+p+'/json',r=>{let c='';r.on('data',d=>c+=d);r.on('end',()=>res(JSON.parse(c)))}));
(async()=>{
 const pages=await getJson('9222'); const t=pages.find(p=>/tv_ui/i.test(p.url))||pages[0];
 const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0; const pend={};
 ws.onmessage=e=>{const m=JSON.parse(e.data); if(pend[m.id]){pend[m.id](m);delete pend[m.id];}};
 await new Promise(r=>ws.onopen=r);
 const send=(m,p)=>new Promise(res=>{const i=++id;pend[i]=res;ws.send(JSON.stringify({id:i,method:m,params:p}))});
 const ev=async x=>{const r=await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true,timeout:60000}); return r.result&&r.result.result?r.result.result.value:null};
 const idx=await ev(`CH.findIndex(c=>c[0]===${JSON.stringify('广东新闻')})`);
 console.log('idx='+idx);
 await ev(`play(${idx})`);
 await sleep(45000);
 const st=await ev(`(function(){var v=video,q=v.getVideoPlaybackQuality();var b=[];try{for(var i=0;i<v.buffered.length;i++)b.push([+v.buffered.start(i).toFixed(1),+v.buffered.end(i).toFixed(1)])}catch(e){}var src='';try{src=curSrc()}catch(e){src='n/a'}var w=document.getElementById('h265wrap');return JSON.stringify({vw:v.videoWidth,vh:v.videoHeight,rs:v.readyState,ns:v.networkState,paused:v.paused,ct:+v.currentTime.toFixed(1),fr:q.totalVideoFrames,drop:q.droppedVideoFrames,buf:b,err:v.error?v.error.code+'/'+v.error.message:null,tr:S.trMode,src:src,h265wrap:w?w.style.display:null,playerHid:document.getElementById('player').className})})()`);
 console.log(st);
 const shot=await send('Page.captureScreenshot',{format:'png'});
 const p='E:/Home PC/NetworkTV/data/shots/gdnews_diag.png';
 fs.mkdirSync('E:/Home PC/NetworkTV/data/shots',{recursive:true});
 fs.writeFileSync(p,Buffer.from(shot.result.data,'base64'));
 console.log('shot='+p);
 ws.close();
})();

