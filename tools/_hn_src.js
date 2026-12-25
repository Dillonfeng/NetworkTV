const https=require('http'), crypto=require('crypto');
function md5(s){ return crypto.createHash('md5').update(s).digest('hex'); }
function dec(d){ d=d.slice(2); d=d.slice(0,20)+d.slice(21); return Buffer.from(d,'base64').toString('utf8'); }
const t=Math.floor(Date.now()/1000), sign=md5('fungolive'+t);
function get(u){ return new Promise(res=>{ const rq=https.get(u,{headers:{'User-Agent':'Mozilla/5.0'},timeout:12000},r=>{let d='';r.setEncoding('utf8');r.on('data',c=>d+=c);r.on('end',()=>res({code:r.statusCode,body:d}));}); rq.on('timeout',()=>{try{rq.destroy();}catch(e){}res({code:'T'});}); rq.on('error',e=>res({code:'E',body:e.message})); }); }
(async()=>{
  for(const id of ['191240','189521','189053','191436']){
    const u='http://nowtv-new.xiaoyouzb.net/channel/get_channel_source?tvId='+id+'&uid=&s_ver=1.1.5&nwtime='+t+'&sign='+sign;
    const r=await get(u);
    let srcs=[];
    try{ const j=JSON.parse(r.body); const o=JSON.parse(dec(j.data)); srcs=(o.sourceLabels||[]).map(x=>x.source).filter(Boolean); }catch(e){ console.log('  '+id+' 解析失败 '+e.message); continue; }
    console.log('\n=== tvId '+id+' 共 '+srcs.length+' 个源');
    srcs.forEach((s,i)=>console.log('   ['+i+'] '+String(s).slice(0,150)));
  }
})();