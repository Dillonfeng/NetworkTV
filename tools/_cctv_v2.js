const http=require('http'),https=require('https');
const {URL}=require('url');
function fetchFollow(url, maxRedir){
  return new Promise((resolvePromise)=>{
    const x=new URL(url);
    const lib=x.protocol==='https:'?https:http;
    const req=lib.request({method:'GET',hostname:x.hostname,port:x.port,path:x.pathname+x.search,
      timeout:6000,headers:{'User-Agent':'Mozilla/5.0','Connection':'close'}},msg=>{
      if(msg.statusCode>=300 && msg.statusCode<400 && msg.headers.location && maxRedir>0){
        const next=new URL(msg.headers.location,x).href;
        msg.resume();
        fetchFollow(next, maxRedir-1).then(resolvePromise);
        return;
      }
      const chunks=[];
      msg.on('data',d=>chunks.push(d));
      msg.on('end',()=>resolvePromise({
        status: msg.statusCode,
        body: Buffer.concat(chunks),
        finalUrl: url
      }));
    });
    req.on('error',e=>resolvePromise({error:e.message}));
    req.on('timeout',()=>{req.destroy(); resolvePromise({error:'timeout'})});
    req.end();
  });
}

(async()=>{
  const ids=['cctv1','cctv2','cctv3','cctv4','cctv5','cctv5p','cctv6','cctv7','cctv8','cctv9',
             'cctv10','cctv11','cctv12','cctv13','cctv14','cctv15','cctv16','cctv17','cctv4k','cctv8k'];
  console.log('===== 带 redirect 跟随 =====\n');
  const pass=[], fail=[];
  for(const id of ids){
    const man=await fetchFollow('http://173.208.212.130:8181/720p/'+id+'.m3u8',3);
    if(man.error){ console.log('❌ '+id+' playlist '+man.error); fail.push(id); continue; }
    if(!man.body?.includes('#EXTM3U')){ console.log('❌ '+id+' playlist '+man.status+' 非M3U8'); fail.push(id); continue; }
    let segUrl=null;
    for(const line of man.body.toString('utf8').split(/\r?\n/)){
      const l=line.trim(); if(!l||l.startsWith('#')) continue;
      try { segUrl=new URL(l, man.finalUrl).href; } catch { segUrl=l; } break;
    }
    if(!segUrl){ console.log('❌ '+id+' 无segment行'); fail.push(id); continue; }
    const seg=await fetchFollow(segUrl,3);
    if(seg.error||seg.status!==200||!seg.body||seg.body.length<1024){
      console.log('❌ '+id+' seg '+(seg.status||seg.error)+' size='+(seg.body?.length||0)); fail.push(id); continue;
    }
    console.log('✅ '+id+' seg='+seg.body.length+'B ts='+(seg.body[0]===0x47));
    pass.push(id);
  }
  console.log('\n✅ PASS('+pass.length+'): '+pass.join(', '));
  console.log('❌ FAIL('+fail.length+'): '+fail.join(', '));
})();
