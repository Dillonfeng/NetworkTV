// 打印某省每台的原始源地址（不判定），用于定位 404 是代号错还是源死
const fs=require('fs'),http=require('http'),https=require('https'),crypto=require('crypto');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
const SRC_API='http://nowtv-new.xiaoyouzb.cn/channel/get_channel_source?tvId=';
function one(u,to=9000){return new Promise(res=>{let done=false,h=null;const fin=o=>{if(!done){done=true;if(h)clearTimeout(h);res(o)}};h=setTimeout(()=>fin({code:0,err:'ht'}),to+4000);let r;try{r=(u.startsWith('https')?https:http).get(u,{headers:{'User-Agent':UA},timeout:to,rejectUnauthorized:false},x=>{const c=[];x.on('data',d=>c.push(d));x.on('end',()=>fin({code:x.statusCode,body:Buffer.concat(c),loc:x.headers.location}))})}catch(e){return fin({code:0,err:e.message})}r.on('timeout',()=>{try{r.destroy()}catch(e){};fin({code:0,err:'timeout'})});r.on('error',e=>fin({code:0,err:e.message}))})}
function qs(){const t=Math.floor(Date.now()/1000);const s=crypto.createHash('md5').update('fungolive'+t).digest('hex');return 'uid=&s_ver=1.1.5&nwtime='+t+'&sign='+s}
function ytDec(d){d=d.slice(2);d=d.slice(0,20)+d.slice(21);return Buffer.from(d,'base64').toString('utf8')}
(async()=>{
  const prov=process.argv[2];
  const list=JSON.parse(fs.readFileSync('tools/_df_all.json','utf8'))[prov];
  const partial=JSON.parse(fs.readFileSync('tools/_mine_'+prov+'.partial.json','utf8'));
  const fail=new Set(partial.filter(x=>!x.ok).map(x=>x.name));
  for(const it of list){
    if(!fail.has(it.name))continue;
    const r=await one(SRC_API+it.id+'&'+qs());
    let srcs=[];
    try{const j=JSON.parse(r.body.toString());const o=JSON.parse(ytDec(j.data));srcs=(o.sourceLabels||[]).map(x=>x.source)}catch(e){}
    console.log(it.name+' ('+it.id+')');
    srcs.forEach(s=>console.log('    '+s.split('@@')[0]));
  }
  process.exit(0);
})();