const https=require('https');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
function get(url,timeout=12000){return new Promise(res=>{
  const rq=https.get(url,{headers:{'User-Agent':UA,'Referer':'http://www.qwmedia.cn/tv.html?tv'},timeout},r=>{
    let d='';r.on('data',c=>d+=c);r.on('end',()=>res({code:r.statusCode,body:d}));
  });
  rq.on('timeout',()=>{rq.destroy();res({code:0,body:''})});
  rq.on('error',e=>res({code:-1,body:e.message}));
})}
async function one(org){
  const a=await get('https://app.litenews.cn/v1/app/play/tv/live?orgid='+org);
  let j;try{j=JSON.parse(a.body)}catch(e){return {org,err:'json'}}
  const list=j.data||[];
  if(!list.length) return {org,err:'empty'};
  const it=list[0];
  const st=it.stream||'';
  if(!st) return {org,name:it.name,err:'nostream'};
  const m=await get(st,12000);
  return {org,name:it.name,st:m.code,size:m.body.length,url:st.slice(0,100)};
}
(async()=>{
  const orgs=[];for(let i=200;i<=300;i++)orgs.push(i);
  const out=[];
  let idx=0;
  async function worker(){while(idx<orgs.length){const o=orgs[idx++];try{out.push(await one(o))}catch(e){out.push({org:o,err:'ex'})}}}
  await Promise.all([worker(),worker(),worker(),worker(),worker(),worker()]);
  out.sort((a,b)=>a.org-b.org);
  const ok=out.filter(x=>x.st===200);
  console.log('=== 可播(200) ===');
  for(const x of ok) console.log(x.org+' '+x.name+' size='+x.size);
  console.log('=== 统计 ===');
  const cnt={};for(const x of out){const k=x.st===200?'200':(x.st===404?'404':(x.st===403?'403':(x.st||x.err||'?')));cnt[k]=(cnt[k]||0)+1}
  console.log(JSON.stringify(cnt));
  console.log('=== 非200明细(前12) ===');
  for(const x of out.filter(y=>y.st!==200).slice(0,12)) console.log(JSON.stringify(x));
  require('fs').writeFileSync('G:/Home PC/NetworkTV/tools/_litenews_check.json',JSON.stringify(out,null,1),'utf8');
})();