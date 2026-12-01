const http=require('http');
function get(u){return new Promise(res=>{const t0=Date.now();const req=http.get(u,{headers:{'User-Agent':'Mozilla/5.0','Referer':'http://112.27.5.218:9901/'}},r=>{const c=[];r.on('data',d=>c.push(d));r.on('end',()=>res({status:r.statusCode,ms:Date.now()-t0,body:Buffer.concat(c),ct:r.headers['content-type']}));});req.on('error',e=>res({error:e.message,ms:Date.now()-t0}));req.setTimeout(8000);});}
(async()=>{
  const host='http://112.27.5.218:9901/tsfile/live/faacts/';
  for(const [name,seg] of [['江西','0138'],['北京','0122'],['江苏','0127'],['河北','0117']]){
    const list=host+`${seg}_1.m3u8?key=txiptv&playlive=1&authid=0`;
    const l=await get(list);
    console.log('\n===',name,seg,'list',l.status||l.error,l.ms+'ms',l.ct);
    if(l.status!==200){continue;}
    const txt=l.body.toString();
    const segs=txt.split(/\r?\n/).filter(x=>x&&!x.startsWith('#'));
    console.log('  segs in list:',segs.length);
    for(const s of segs.slice(0,3)){
      const su=new URL(s,list).href;
      const r=await get(su);
      console.log('   ',r.status||r.error,r.ms+'ms',r.body.length+'B',s.slice(0,40));
    }
  }
})();
