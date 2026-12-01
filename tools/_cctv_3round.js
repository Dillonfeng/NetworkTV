// 测 CCTV-1,2,3 连续 3 轮，排除间歇性
const http=require('http'),https=require('https');
const {URL}=require('url');
function fetchFollow(url, maxRedir){
  return new Promise((resP)=>{
    const x=new URL(url), lib=x.protocol==='https:'?https:http;
    const req=lib.request({method:'GET',hostname:x.hostname,port:x.port,path:x.pathname+x.search,
      timeout:6000,headers:{'User-Agent':'Mozilla/5.0','Connection':'close'}},msg=>{
      if(msg.statusCode>=300 && msg.statusCode<400 && msg.headers.location && maxRedir>0){
        const next=new URL(msg.headers.location,x).href; msg.resume();
        fetchFollow(next, maxRedir-1).then(resP); return;
      }
      const chunks=[];
      msg.on('data',d=>chunks.push(d));
      msg.on('end',()=>resP({status:msg.statusCode,body:Buffer.concat(chunks),finalUrl:url}));
    });
    req.on('error',e=>resP({error:e.message}));
    req.on('timeout',()=>{req.destroy(); resP({error:'timeout'})});
    req.end();
  });
}
async function verifyOne(id){
  const man=await fetchFollow('http://173.208.212.130:8181/720p/'+id+'.m3u8',3);
  if(man.error||!man.body?.includes('#EXTM3U')) return false;
  let segUrl=null;
  for(const line of man.body.toString('utf8').split(/\r?\n/)){
    const l=line.trim(); if(!l||l.startsWith('#')) continue;
    try { segUrl=new URL(l, man.finalUrl).href; } catch { segUrl=l; } break;
  }
  if(!segUrl) return false;
  const seg=await fetchFollow(segUrl,3);
  return !seg.error && seg.status===200 && seg.body && seg.body.length>1024;
}
(async()=>{
  const ids=['cctv1','cctv2','cctv3','cctv4','cctv6','cctv8','cctv14','cctv15','cctv17'];
  const rounds = {}; ids.forEach(i=>rounds[i]=[]);
  for(let r=1; r<=3; r++){
    console.log('\n=== 第 '+r+' 轮 ===');
    for(const id of ids){
      const ok = await verifyOne(id);
      rounds[id].push(ok);
      console.log((ok?'✅':'❌')+' '+id);
    }
  }
  console.log('\n=== 汇总 ===');
  for(const id of ids){
    const oks = rounds[id].filter(x=>x).length;
    console.log((oks>=2?'✅':'❌')+' '+id+'  '+rounds[id].map(x=>x?'P':'F').join('/')+'  ('+oks+'/3)');
  }
})();
