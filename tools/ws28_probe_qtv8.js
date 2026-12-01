const https=require('https'),fs=require('fs'),path=require('path');
function get(u){return new Promise(res=>{const req=https.get(u,{headers:{'User-Agent':'Mozilla/5.0'}},r=>{const c=[];r.on('data',d=>c.push(d));r.on('end',()=>res({status:r.statusCode,buf:Buffer.concat(c)}));});req.on('error',e=>res({error:e.message}));req.setTimeout(10000);});}
(async()=>{
  for(const [name,u] of [['main','https://www.qtv.com.cn/shouye/js/DHYPlayer/main.84f9f549.min.js'],['player','https://www.qtv.com.cn/shouye/js/DHYPlayer/player.min.js?d=904']]){
    const r=await get(u);
    const f=path.join(__dirname,'qtv_'+name+'.js');
    fs.writeFileSync(f,r.buf);
    const t=r.buf.toString();
    console.log('===',name,r.status,'len',t.length);
    ['PROTECTED','ARCVIDEO','decrypt','Decrypt','key','AES','aes','xhr','fetch','drm','Authorization','token','sign'].forEach(k=>{
      const idx=t.indexOf(k);
      if(idx>=0) console.log('  hit',k,'@',idx,':',t.slice(Math.max(0,idx-30),idx+60).replace(/\s+/g,' '));
    });
  }
})();
