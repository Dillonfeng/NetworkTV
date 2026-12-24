const https=require('https'), crypto=require('crypto');
const KEY='6ca114a836ac7d73';
const agent=new https.Agent({keepAlive:true});
function q(p){
  return new Promise(res=>{
    const ts=Math.floor(Date.now()/1000);
    const sign=crypto.createHash('sha256').update(KEY+ts).digest('hex');
    const u='https://pubmod.hntv.tv/program/getAuth/live/class/program/'+p+'/';
    const rq=https.get(u,{headers:{'user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',sign,timestamp:String(ts),referer:'https://static.hntv.tv/kds/'},timeout:9000,agent},r=>{
      let d=''; r.setEncoding('utf8'); r.on('data',c=>d+=c);
      r.on('end',()=>res({p,code:r.statusCode,body:d}));
    });
    rq.on('timeout',()=>{try{rq.destroy();}catch(e){}res({p,code:'T',body:''});});
    rq.on('error',e=>res({p,code:'E',body:e.message}));
  });
}
(async()=>{
  for(const p of [1,2,3,4,5,6,7,8,9,10,12,13,14,15,16,20,21,30,40]){
    const r=await q(p);
    let names=[];
    try{ const j=JSON.parse(r.body); if(Array.isArray(j)) names=j.map(x=>x.name+'('+x.cid+')'); }catch(e){}
    if(names.length){ console.log('program '+p+' ['+names.length+'] '+names.slice(0,10).join(', ')); }
    else { console.log('program '+p+' -> '+r.code+' '+(r.body||'').slice(0,60)); }
  }
})();