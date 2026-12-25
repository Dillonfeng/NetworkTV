const http=require('http'),crypto=require('crypto'),fs=require('fs');
const UA='Mozilla/5.0';
function get(u){return new Promise(res=>{
  let done=false;const fin=o=>{if(!done){done=true;res(o)}};
  const r=http.get(u,{headers:{'User-Agent':UA},timeout:20000},x=>{
    const ch=[];x.on('data',c=>ch.push(c));
    x.on('end',()=>fin({code:x.statusCode,body:Buffer.concat(ch)}));
  });
  r.on('timeout',()=>{try{r.destroy()}catch(e){};fin({code:0,err:'timeout'})});
  r.on('error',e=>fin({code:0,err:e.message}));
});}
function qs(){const t=Math.floor(Date.now()/1000);const sign=crypto.createHash('md5').update('fungolive'+t).digest('hex');return 'uid=&s_ver=1.1.5&nwtime='+t+'&sign='+sign}
function check(buf){
  let i=0;
  while(i<buf.length){
    const b=buf[i]; let need=0;
    if(b<0x80){ i++; continue }
    if((b&0xE0)===0xC0) need=1;
    else if((b&0xF0)===0xE0) need=2;
    else if((b&0xF8)===0xF0) need=3;
    else return false;
    if(i+need>=buf.length) return true;
    for(let k=1;k<=need;k++){ if((buf[i+k]&0xC0)!==0x80) return false }
    i += need+1;
  }
  return true;
}
function heal(data){
  // 前缀长度不定：找到第一个使 base64 串能持续合法解码的起点
  for(let start=0;start<=4;start++){
    let i=start, bytes=Buffer.alloc(0), ok=true, skips=0;
    while(i+4<=data.length){
      const chunk=data.slice(i,i+4);
      if(!/^[A-Za-z0-9+/]{4}$/.test(chunk)){ i+=1; skips++; continue }
      const cand=Buffer.from(chunk,'base64');
      const test=Buffer.concat([bytes,cand]);
      if(!check(test)){ i+=1; skips++; continue }
      bytes=test; i+=4;
    }
    const s=bytes.toString('utf8');
    if(s.startsWith('[{"')||s.startsWith('{"')) return {s,start,skips,len:bytes.length};
  }
  return null;
}
(async()=>{
  const provs=process.argv.slice(2);
  const out={};
  for(const p of provs){
    const r=await get('http://nowtv-new.xiaoyouzb.cn/channel/get_df_channel_by_province?province='+encodeURIComponent(p)+'&'+qs());
    let data;
    try{ data=JSON.parse(r.body.toString()).data }catch(e){ console.log('['+p+'] 响应异常'); continue }
    if(!data){ console.log('['+p+'] 无 data'); continue }
    const h=heal(data);
    if(!h){ console.log('['+p+'] 解码失败'); continue }
    const names=[...h.s.matchAll(/"tvName":"([^"]*)"/g)].map(m=>m[1]);
    const ids=[...h.s.matchAll(/"contentId":"([^"]*)"/g)].map(m=>m[1]);
    const items=names.map((n,i)=>({name:n,id:ids[i]}));
    out[p]=items;
    console.log('\n===== '+p+'  共 '+items.length+' 条  (前缀'+h.start+' 跳过'+h.skips+')');
    items.forEach((x,i)=>console.log('  '+String(i+1).padStart(2)+'. '+x.name.padEnd(14)+' id='+x.id));
  }
  fs.writeFileSync('E:/Home PC/NetworkTV/tools/_df_all.json',JSON.stringify(out,null,1),'utf8');
  process.exit(0);
})();