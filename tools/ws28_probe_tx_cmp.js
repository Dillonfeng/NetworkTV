const http=require('http');
function get(u){return new Promise(res=>{const t0=Date.now();const req=http.get(u,{headers:{'User-Agent':'Mozilla/5.0'}},r=>{const c=[];r.on('data',d=>c.push(d));r.on('end',()=>res({status:r.statusCode,ms:Date.now()-t0,body:Buffer.concat(c)}));});req.on('error',e=>res({error:e.message,ms:Date.now()-t0}));req.setTimeout(10000);});}
(async()=>{
  const pools=[
    ['183.237','http://183.237.95.108:9901/tsfile/live/',['1056','1040']],
    ['120.196','http://120.196.235.42:9901/tsfile/live/',['1105']],
    ['120.198','http://120.198.84.146:9901/tsfile/live/',['1013']],
    ['183.239','http://183.239.248.218:8181/tsfile/live/',['1048']],
  ];
  for(const [name,host,segs] of pools){
    for(const seg of segs){
      const list=host+`${seg}_1.m3u8?key=txiptv&playlive=1&authid=0`;
      const l=await get(list);
      if(l.status!==200){console.log(name,seg,'list',l.status||l.error);continue;}
      const txt=l.body.toString();
      const ss=txt.split(/\r?\n/).filter(x=>x&&!x.startsWith('#'));
      console.log('\n',name,seg,'list',l.ms+'ms','segs',ss.length);
      for(const s of ss.slice(0,2)){
        const su=new URL(s,list).href;
        const r=await get(su);
        console.log('  ',r.status||r.error,r.ms+'ms',r.body.length+'B');
      }
    }
  }
})();
