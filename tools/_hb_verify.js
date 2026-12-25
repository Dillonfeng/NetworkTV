// hebyun 云平台地址复验：原档 + 换码率档 + http/https，串行低并发排除抖动
const http=require('http'),https=require('https'),url0=require('url');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
function one(u,to=9000){return new Promise(res=>{let done=false,h=null;const fin=o=>{if(!done){done=true;if(h)clearTimeout(h);res(o)}};h=setTimeout(()=>fin({code:0,err:'ht'}),to+4000);let r;try{r=(u.startsWith('https')?https:http).get(u,{headers:{'User-Agent':UA},timeout:to,rejectUnauthorized:false},x=>{const c=[];x.on('data',d=>c.push(d));x.on('end',()=>fin({code:x.statusCode,body:Buffer.concat(c),loc:x.headers.location}))})}catch(e){return fin({code:0,err:e.message})}r.on('timeout',()=>{try{r.destroy()}catch(e){};fin({code:0,err:'timeout'})});r.on('error',e=>fin({code:0,err:e.message}))})}
function abs(u,b){if(!u)return '';if(u.startsWith('http'))return u;try{return new url0.URL(u,b).href}catch(e){return u}}
async function deep(e){
  let cur=e,hop=0,depth=0;
  while(depth<5){
    const r=await one(cur);
    if(r.code>=300&&r.code<400&&r.loc&&hop<4){cur=abs(r.loc,cur);hop++;continue}
    if(r.code!==200||!r.body)return {ok:false,why:r.code===0?('网络:'+(r.err||'')):('码'+r.code)};
    const t=r.body.toString('utf8',0,6000);
    if(!/^#EXTM3U/.test(t.trim()))return {ok:false,why:'非m3u8'};
    const uris=t.split(/\r?\n/).map(x=>x.trim()).filter(l=>l&&!l.startsWith('#'));
    if(!uris.length)return {ok:false,why:'空列表'};
    const tgt=abs(uris[0],cur);
    if(/EXT-X-STREAM-INF/.test(t)){cur=tgt;depth++;continue}
    const sg=await one(tgt,12000);
    const kb=Math.round((sg.body?sg.body.length:0)/1024);
    if(sg.code===200&&kb>=25)return {ok:true,why:kb+'KB'};
    return {ok:false,why:'分片'+(sg.code||'x')+' '+kb+'KB'};
  }
  return {ok:false,why:'深'};
}
(async()=>{
  const urls=require('fs').readFileSync(process.argv[2],'utf8').split(/\r?\n/).filter(x=>/hebyun\.com\.cn/.test(x));
  // 先跑一条已知可播做网络对照
  const ctrl=await deep('https://jwcdnqx.hebyun.com.cn/live/hdxwzh/1500k/tzwj_video.m3u8');
  console.log('对照 hdxwzh: '+(ctrl.ok?'OK '+ctrl.why:'失败 '+ctrl.why)+'\n');
  for(const u of urls){
    const r=await deep(u);
    if(r.ok){ console.log('OK  '+u.replace(/^https?:\/\/[^/]+\/live\//,'').replace('/tzwj_video.m3u8','')+'   '+r.why); continue }
    const m=/^(https?):\/\/([^/]+)\/live\/([^/]+)\/(\d+k)\/(tzwj_video\.m3u8)$/.exec(u);
    let alt='';
    if(m){
      const [,proto,host,code,rate,file]=m;
      for(const rr of ['1000k','800k','500k','2000k','3000k']){
        if(rr===rate)continue;
        const u2=proto+'://'+host+'/live/'+code+'/'+rr+'/'+file;
        const r2=await deep(u2);
        if(r2.ok){ alt='换'+rr+' OK '+r2.why; break }
      }
      if(!alt){
        const u3=(proto==='https'?'http':'https')+'://'+host+'/live/'+code+'/'+rate+'/'+file;
        const r3=await deep(u3);
        if(r3.ok)alt='换协议 OK '+r3.why;
      }
    }
    console.log('--  '+u.replace(/^https?:\/\/[^/]+\/live\//,'').replace('/tzwj_video.m3u8','')+'   '+r.why+(alt?'   => '+alt:''));
  }
  process.exit(0);
})();