const http=require('http'),crypto=require('crypto');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function sg(){const t=Math.floor(Date.now()/1000);return {t,sign:crypto.createHash('md5').update('fungolive'+t).digest('hex')}}
function get(u){return new Promise(res=>{const r=http.get(u,{headers:{'User-Agent':UA},timeout:10000},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>res(d))});r.on('error',e=>res('ERR '+e.message));r.on('timeout',()=>{r.destroy();res('TIMEOUT')})})}
function dec(d){d=d.slice(2);d=d.slice(0,20)+d.slice(21);return Buffer.from(d,'base64').toString('utf8')}
(async()=>{
  for(const id of ['90590','90591','90592','90593','90594','90595','90596']){
    const a=sg();
    const d=await get('http://nowtv-new.xiaoyouzb.net/channel/get_channel_source?tvId='+id+'&uid=&s_ver=1.1.5&nwtime='+a.t+'&sign='+a.sign);
    let s='';
    try{s=dec(JSON.parse(d).data)}catch(e){console.log(id,'dec fail',e.message);continue}
    let j;try{j=JSON.parse(s)}catch(e){console.log(id,'json fail',s.slice(0,80));continue}
    console.log('### '+id);
    for(const x of (j.sourceLabels||[])) console.log('   ['+x.qualityName+'] '+x.source);
    for(const x of (j.backSourceLabels||[])) console.log('   BACK ['+x.qualityName+'] '+x.source);
  }
})();