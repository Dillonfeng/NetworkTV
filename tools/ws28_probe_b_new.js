const http=require('http');
function get(u){return new Promise(res=>{const t0=Date.now();const req=http.get(u,{headers:{'User-Agent':'Mozilla/5.0'}},r=>{const c=[];r.on('data',d=>c.push(d));r.on('end',()=>res({status:r.statusCode,ms:Date.now()-t0,body:Buffer.concat(c),ct:r.headers['content-type']}));});req.on('error',e=>res({error:e.message,ms:Date.now()-t0}));req.setTimeout(10000);});}
(async()=>{
  const host='http://120.196.235.42:9901/tsfile/live/';
  for(const [name,pid] of [['北京卫视','1055'],['江西卫视','1058']]){
    const list=host+`${pid}_1.m3u8?key=txiptv&playlive=1&authid=0`;
    const l=await get(list);
    console.log('\n===',name,pid,'list',l.status||l.error,l.ms+'ms',l.ct);
    if(l.status!==200)continue;
    const ss=l.body.toString().split(/\r?\n/).filter(x=>x&&!x.startsWith('#'));
    console.log('  segs',ss.length);
    for(const s of ss.slice(0,3)){
      const su=new URL(s,list).href;
      const r=await get(su);
      console.log('   ',r.status||r.error,r.ms+'ms',r.body.length+'B');
    }
  }
})();
