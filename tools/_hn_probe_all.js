const http=require('http'), https=require('https'), crypto=require('crypto'), fs=require('fs');
const {URL}=require('url');
const md5=s=>crypto.createHash('md5').update(s).digest('hex');
const dec=d=>{d=d.slice(2);d=d.slice(0,20)+d.slice(21);return Buffer.from(d,'base64').toString('utf8');};
const t=Math.floor(Date.now()/1000), sign=md5('fungolive'+t);
function get(u,to){ return new Promise(res=>{ let x; try{x=new URL(u);}catch(e){return res({code:'bad'});} const lib=x.protocol==='https:'?https:http; let rq;
  try{ rq=lib.get(u,{headers:{'User-Agent':'Mozilla/5.0','Referer':x.origin+'/'},timeout:to||12000},r=>{ const code=r.statusCode;
    if([301,302,303,307,308].includes(code)&&r.headers.location){ r.resume(); const nx=new URL(r.headers.location,u).toString(); return get(nx,to).then(z=>res(Object.assign(z,{hops:(z.hops||0)+1}))); }
    let d=''; r.setEncoding('utf8'); r.on('data',c=>{if(d.length<100000)d+=c;}); r.on('end',()=>res({code,body:d,final:u,hops:0}));
  }); }catch(e){ return res({code:'err'}); }
  rq.on('timeout',()=>{try{rq.destroy();}catch(e){}res({code:'T'});}); rq.on('error',e=>res({code:'E',body:e.message}));
});}
(async()=>{
  const ids=JSON.parse(fs.readFileSync('G:/Home PC/NetworkTV/tools/_hn_city_ids.json','utf8'));
  const out=[];
  for(const name of Object.keys(ids)){
    const id=ids[name];
    const r=await get('http://nowtv-new.xiaoyouzb.net/channel/get_channel_source?tvId='+id+'&uid=&s_ver=1.1.5&nwtime='+t+'&sign='+sign);
    let srcs=[];
    try{ const j=JSON.parse(r.body); const o=JSON.parse(dec(j.data)); srcs=(o.sourceLabels||[]).map(x=>x.source).filter(Boolean); }catch(e){}
    for(const s of srcs){
      const clean=String(s).split('@@')[0];
      const rs=await get(clean,14000);
      let verdict='?';
      if(rs.code===200){ verdict = /^#EXTM3U/i.test((rs.body||'').trim()) ? 'HLS' : ('BODY:'+(rs.body||'').trim().slice(0,18).replace(/\s/g,' ')); }
      else verdict=String(rs.code);
      out.push({name,id,src:clean,code:rs.code,verdict});
      console.log([(name+'            ').slice(0,14),(String(rs.code)+'    ').slice(0,6),(verdict+'        ').slice(0,12),clean.slice(0,110)].join(' | '));
    }
  }
  fs.writeFileSync('G:/Home PC/NetworkTV/tools/_hn_city_src.json', JSON.stringify(out,null,1));
  console.log('\nTOTAL ' + out.length + ' 源, HLS=' + out.filter(x=>x.verdict==='HLS').length);
})();