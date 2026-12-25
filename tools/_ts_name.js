// tools/_ts_name.js  从 TS 分片的 SDT 表里读出台名（不需要播放器/ffmpeg）
const http=require('http');
const HOST='tvpull.dxhmt.cn', PORT=9081;
function getBuf(host,port,path,ms,max){
  return new Promise(res=>{
    let done=false;
    const rq=http.get({host,port,path,headers:{'User-Agent':'Mozilla/5.0'},timeout:ms||9000},r=>{
      const chunks=[]; let total=0;
      r.on('data',c=>{ total+=c.length; if(total<=(max||4*1024*1024)) chunks.push(c); else { try{r.destroy();}catch(e){} } });
      r.on('end',()=>{ if(!done){done=true;res(Buffer.concat(chunks));} });
      r.on('close',()=>{ if(!done){done=true;res(Buffer.concat(chunks));} });
    });
    rq.on('timeout',()=>{ try{rq.destroy();}catch(e){} if(!done){done=true;res(Buffer.alloc(0));} });
    rq.on('error',()=>{ if(!done){done=true;res(Buffer.alloc(0));} });
  });
}
function decode(b){
  let s='';
  try{ s=new TextDecoder('gbk').decode(b); }catch(e){ s=b.toString('utf8'); }
  return s.replace(/[\x00-\x1f]/g,'').trim();
}
function parseSDT(buf){
  const names=[];
  let i=0;
  while(i+188<=buf.length){
    if(buf[i]!==0x47){ i++; continue; }
    const b1=buf[i+1], b2=buf[i+2], b3=buf[i+3];
    const pid=((b1&0x1f)<<8)|b2, pusi=(b1&0x40)!==0, afc=(b3>>4)&0x3;
    let p=i+4;
    if(afc===2||afc===3){ const afl=buf[p]; p+=1+afl; }
    if(afc===1||afc===3){
      if(pusi) p+=1+buf[p];
      if(pid===0x11){
        // SDT section
        const tbl=buf[p];
        if(tbl===0x42){
          const len=((buf[p+1]&0x0f)<<8)|buf[p+2];
          let q=p+11; // header: table(1)+len(2)+tsid(2)+ver(1)+sec(1)+last(1)+orig_net(2)+reserved(1)
          const end=p+3+len-4;
          while(q<end && q+5<buf.length){
            const serviceId=(buf[q]<<8)|buf[q+1];
            const dlen=((buf[q+3]&0x0f)<<8)|buf[q+4];
            let d=q+5;
            const dEnd=d+dlen;
            while(d+2<=dEnd){
              const tag=buf[d], l=buf[d+1];
              if(tag===0x48){
                let x=d+2;
                const pl=buf[x]; const prov=decode(buf.slice(x+1,x+1+pl)); x+=1+pl;
                const sl=buf[x]; const name=decode(buf.slice(x+1,x+1+sl));
                if(name) names.push({serviceId, provider:prov, name});
              }
              d+=2+l;
            }
            q=dEnd;
          }
        }
      }
    }
    i+=188;
  }
  return names;
}
(async()=>{
  const codes=process.argv.slice(2);
  for(const c of codes){
    const pl=await getBuf(HOST,PORT,'/tv/'+c+'-1.m3u8',8000,60000);
    const txt=pl.toString('utf8');
    const seg=(txt.split(/\r?\n/).find(l=>l&&!l.startsWith('#'))||'').replace(/\.\.\//,'');
    if(!seg){ console.log(c+' 无分片'); continue; }
    const segPath=seg.startsWith('http')?seg:'/tv/'+seg;
    let buf;
    if(segPath.startsWith('http')){ buf=Buffer.alloc(0); }
    else { buf=await getBuf(HOST,PORT,segPath,12000,4*1024*1024); }
    console.log('\n=== '+c+'  分片='+seg+'  字节='+buf.length);
    if(!buf.length) continue;
    const names=parseSDT(buf);
    if(!names.length){ console.log('   SDT 无台名'); }
    else { names.forEach(n=>console.log('   serviceId='+n.serviceId+'  台名="'+n.name+'"  provider="'+n.provider+'"')); }
  }
})();