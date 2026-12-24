const https=require('https'),crypto=require('crypto');
const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const PAD='0000000000000000';
function pulse(){return new Promise((res,rej)=>{https.get('https://feiying.litenews.cn/api/v1/auth/pulse',{headers:{'User-Agent':UA,Referer:'https://v.iqilu.com/live/qlpd/',Origin:'https://v.iqilu.com'},timeout:8000},r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d).data)}catch(e){rej(e)}})}).on('error',rej)})}
(async()=>{
  const cid=process.argv[2]||'261';
  const {a,b}=await pulse();
  const ms=Date.now();
  const s=crypto.createHash('md5').update(String(cid)+ms+b,'utf8').digest('hex');
  const c=crypto.createCipheriv('aes-128-cbc',Buffer.from(a,'utf8'),Buffer.from(PAD,'utf8'));
  const body=Buffer.concat([c.update(JSON.stringify({channelMark:String(cid)}),'utf8'),c.final()]).toString('base64');
  const r=await new Promise((res,rej)=>{
    const rq=https.request('https://feiying.litenews.cn/api/v1/auth/exchange?t='+ms+'&s='+s,{method:'POST',headers:{'User-Agent':UA,Referer:'https://v.iqilu.com/live/qlpd/',Origin:'https://v.iqilu.com',Accept:'*/*, text/plain, */*','Content-Type':'text/plain','Content-Length':Buffer.byteLength(body),'X-Requested-With':'XMLHttpRequest'},timeout:10000},x=>{let d='';x.on('data',v=>d+=v);x.on('end',()=>res({status:x.statusCode,raw:d}))});
    rq.on('error',rej);rq.write(body);rq.end();
  });
  console.log('[cid='+cid+'] http='+r.status+' rawLen='+r.raw.length);
  console.log('  原文: '+r.raw.substring(0,400));
  try{
    const dec=crypto.createDecipheriv('aes-128-cbc',Buffer.from(a,'utf8'),Buffer.from(PAD,'utf8'));
    console.log('  解密: '+Buffer.concat([dec.update(Buffer.from(r.raw.trim(),'base64')),dec.final()]).toString('utf8').substring(0,300));
  }catch(e){ console.log('  解密失败: '+e.message); }
})();