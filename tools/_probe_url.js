// 通用三层 URL 探针：node tools/_probe_url.js <url1> <url2> ...
// 跟 3xx → m3u8(master 则下钻 variant) → 取首片，输出码/大小/结论
const http=require('http'),https=require('https'),url0=require('url');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
function one(u,to=9000,hdr){return new Promise(res=>{
  let done=false,hard=null;const fin=o=>{if(!done){done=true;if(hard)clearTimeout(hard);res(o)}};
  hard=setTimeout(()=>fin({code:0,err:'hard-timeout'}),to+4000);
  let r;try{r=(u.startsWith('https')?https:http).get(u,{headers:Object.assign({'User-Agent':UA},hdr||{}),timeout:to,rejectUnauthorized:false},x=>{
    const ch=[];x.on('data',c=>ch.push(c));x.on('end',()=>fin({code:x.statusCode,body:Buffer.concat(ch),loc:x.headers.location,hd:x.headers}));
  })}catch(e){return fin({code:0,err:e.message})}
  r.on('timeout',()=>{try{r.destroy()}catch(e){};fin({code:0,err:'timeout'})});
  r.on('error',e=>fin({code:0,err:e.message}));
});}
function abs(u,base){if(!u)return '';if(u.startsWith('http'))return u;try{return new url0.URL(u,base).href}catch(e){return u}}
async function deep(entry,hdr){
  let cur=entry,hop=0,depth=0;
  while(depth<5){
    const r=await one(cur,9000,hdr);
    if(r.code>=300&&r.code<400&&r.loc&&hop<4){cur=abs(r.loc,cur);hop++;continue}
    if(r.code!==200||!r.body)return {ok:false,why:'码'+r.code+' '+(r.err||''),at:cur};
    const txt=r.body.toString('utf8',0,6000);
    if(!/^#EXTM3U/.test(txt.trim()))return {ok:false,why:'非m3u8:'+txt.replace(/\s+/g,' ').slice(0,40),at:cur};
    const uris=txt.split(/\r?\n/).map(x=>x.trim()).filter(l=>l&&!l.startsWith('#'));
    if(!uris.length)return {ok:false,why:'空列表',at:cur};
    const tgt=abs(uris[0],cur);
    if(/EXT-X-STREAM-INF/.test(txt)){cur=tgt;depth++;continue}
    const sg=await one(tgt,12000,hdr);
    const kb=Math.round((sg.body?sg.body.length:0)/1024);
    if(sg.code===200&&kb>=25)return {ok:true,why:kb+'KB 分片',at:cur};
    return {ok:false,why:'分片'+sg.code+' '+kb+'KB',at:cur};
  }
  return {ok:false,why:'层级过深',at:cur};
}
(async()=>{
  const urls=process.argv.slice(2);
  for(const u of urls){
    const r=await deep(u);
    console.log((r.ok?'OK  ':'--  ')+u+'\n      '+r.why);
  }
  process.exit(0);
})();