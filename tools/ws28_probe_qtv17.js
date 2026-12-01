const https=require('https');
function get(u){return new Promise(res=>{const req=https.get(u,{headers:{'User-Agent':'Mozilla/5.0','Referer':'https://www.qtv.com.cn/'}},r=>{const c=[];r.on('data',d=>c.push(d));r.on('end',()=>res({status:r.statusCode,body:Buffer.concat(c).toString('utf8')}));});req.on('error',e=>res({error:e.message}));req.setTimeout(10000);});}
(async()=>{
  const idx=await get('https://www.qtv.com.cn/live/tv/index.shtml');
  const links=[...new Set((idx.body.match(/tv_[a-z0-9]+\.shtml/g)||[]))];
  console.log('links:',links);
  for(const l of links){
    const u='https://www.qtv.com.cn/live/tv/'+l;
    const r=await get(u);
    const ch=(r.body.match(/channelName\s*:\s*'([^']+)'/)||[])[1];
    const cid=(r.body.match(/channelId\s*:\s*'([^']+)'/)||[])[1];
    const chn=(r.body.match(/channel\s*:\s*'([^']+)'/)||[])[1];
    console.log(l,'status',r.status,'channel=',chn,'channelName=',ch,'channelId=',cid);
  }
})();
