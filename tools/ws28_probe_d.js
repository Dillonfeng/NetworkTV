const http=require('http'),https=require('https');
const targets=[
 ['河南卫视','790187291'],['湖北卫视','947472496'],['东南卫视','849116810'],
 ['海南卫视','947472502'],['中国农林卫视','956904896'],['海峡卫视','849119120'],
 ['兵团卫视','956923145'],['大湾区卫视','608917627'],['宁夏卫视','738910535'],
];
function get(u,depth){
  return new Promise(res=>{
    const lib=u.startsWith('https')?https:http;
    const t0=Date.now();
    const req=lib.get(u,{headers:{'User-Agent':'Mozilla/5.0'}},r=>{
      let body='';r.on('data',d=>body+=d);r.on('end',()=>res({status:r.statusCode,ms:Date.now()-t0,ct:r.headers['content-type'],loc:r.headers.location,body:body.slice(0,80)}));
    });
    req.on('error',e=>res({error:e.message,ms:Date.now()-t0}));
    req.setTimeout(8000);req.on('timeout',()=>{req.destroy();res({timeout:true});});
  });
}
async function chain(pid){
  let u='http://8.137.121.66:20241/'+pid;const hops=[];
  for(let d=0;d<5;d++){
    const r=await get(u,d);
    hops.push(`${r.status||r.error||r.timeout}${r.loc?' -> '+r.loc.slice(0,50):''} ${r.ct||''}`);
    if(r.status>=300&&r.status<400&&r.loc){u=new URL(r.loc,u).href;continue;}
    return {hops,final:r};
  }
  return {hops,final:{status:'redirect-loop'}};
}
(async()=>{
  for(const [name,pid] of targets){
    const {hops,final}=await chain(pid);
    const ok=final.status===200&&/mpegurl|mp2t|video/.test(final.ct||'');
    console.log(`${ok?'LIVE':'DEAD'} ${name} ${pid} :: ${hops.join(' | ')}`);
  }
})();
