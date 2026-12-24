const http=require('http'), https=require('https'), crypto=require('crypto');
function sha256(s){ return crypto.createHash('sha256').update(s).digest('hex'); }
function get(u,hd){ return new Promise(res=>{ const lib=u.startsWith('https')?https:http; let rq; try{ rq=lib.get(u,{headers:hd,timeout:12000},r=>{let d='';r.setEncoding('utf8');r.on('data',c=>d+=c);r.on('end',()=>res({code:r.statusCode,body:d}));}); }catch(e){ return res({code:'E',body:e.message}); } rq.on('timeout',()=>{try{rq.destroy();}catch(e){}res({code:'T',body:''});}); rq.on('error',e=>res({code:'E',body:e.message})); }); }
(async()=>{
  const t=Math.floor(Date.now()/1000);
  const hd={'sign':sha256('6ca114a836ac7d73'+t),'timestamp':String(t),'referer':'https://static.hntv.tv/kds/','User-Agent':'okhttp/3.12.0'};
  for(const c of [1,2,3,4,5,7,8,9,10,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30]){
    const u='https://pubmod.hntv.tv/program/getAuth/live/class/program/'+c+'/';
    const r=await get(u,hd);
    let j=null, names=[];
    try{ j=JSON.parse(r.body); if(Array.isArray(j)) names=j.map(x=>x.name+'('+x.cid+')'); }catch(e){}
    console.log('class '+c+' code='+r.code+' len='+r.body.length+' 条='+(names.length||0));
    if(names.length){ console.log('    '+names.join(' | ').slice(0,400)); }
  }
})();