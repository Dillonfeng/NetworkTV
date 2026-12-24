// tools/_hn_src_all.js  拉云图 KDS 全部河南地市台的最新源（接口每次续签，不能复用旧值）
const http=require('http'), crypto=require('crypto'), fs=require('fs');
function md5(s){ return crypto.createHash('md5').update(s).digest('hex'); }
function dec(d){ d=d.slice(2); d=d.slice(0,20)+d.slice(21); return Buffer.from(d,'base64').toString('utf8'); }
const ids=JSON.parse(fs.readFileSync(__dirname+'/_hn_city_ids.json','utf8'));
const t=Math.floor(Date.now()/1000), sign=md5('fungolive'+t);
function get(u){ return new Promise(res=>{ const rq=http.get(u,{headers:{'User-Agent':'Mozilla/5.0','Accept':'*/*'},timeout:12000},r=>{let d='';r.setEncoding('utf8');r.on('data',c=>d+=c);r.on('end',()=>res({code:r.statusCode,body:d}));}); rq.on('timeout',()=>{try{rq.destroy();}catch(e){}res({code:'T'});}); rq.on('error',e=>res({code:'E',body:e.message})); }); }
(async()=>{
  const out=[];
  for(const name of Object.keys(ids)){
    const id=ids[name];
    const u='http://nowtv-new.xiaoyouzb.net/channel/get_channel_source?tvId='+id+'&uid=&s_ver=1.1.5&nwtime='+t+'&sign='+sign;
    const r=await get(u);
    let srcs=[];
    try{ const j=JSON.parse(r.body); const o=JSON.parse(dec(j.data)); srcs=(o.sourceLabels||[]).map(x=>x.source).filter(Boolean); }
    catch(e){ console.log('解析失败 '+name+'('+id+') code='+r.code+' '+e.message); continue; }
    console.log('=== '+name+' ('+id+') 源 '+srcs.length+' 个');
    srcs.forEach(s=>{ console.log('    '+String(s).slice(0,140)); out.push({name,id,src:s}); });
  }
  fs.writeFileSync(__dirname+'/_hn_src_all.json',JSON.stringify(out,null,1));
  console.log('\n合计 '+out.length+' 条，已写 _hn_src_all.json');
})();