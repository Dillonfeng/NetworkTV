const https=require('https');
function get(u){return new Promise(res=>{const req=https.get(u,{headers:{'User-Agent':'Mozilla/5.0','Referer':'https://www.qtv.com.cn/'}},r=>{const c=[];r.on('data',d=>c.push(d));r.on('end',()=>res({status:r.statusCode,body:Buffer.concat(c)}));});req.on('error',e=>res({error:e.message}));req.setTimeout(10000);});}
(async()=>{
  for(const cn of ['qtv1at','qtv2at','qtv4at','qtv6at']){
    const list=await get(`https://video10.qtv.com.cn/drm/${cn}/manifest.m3u8`);
    let seg=null,segHead='';
    if(list.status===200){
      const txt=list.body.toString();
      seg=txt.split(/\r?\n/).find(l=>l&&!l.startsWith('#'));
      if(seg){
        const su=new URL(seg,`https://video10.qtv.com.cn/drm/${cn}/manifest.m3u8`).href;
        const s=await get(su);
        segHead=s.body.slice(0,18).toString('latin1');
        console.log(cn,'list200 seg',seg,'head18=',JSON.stringify(segHead),'bytes',s.body.length);
      }
    } else console.log(cn,'list',list.status);
  }
  for(const p of ['tv_qtvdj.shtml','tv_cctv13.shtml']){
    const r=await get('https://www.qtv.com.cn/live/tv/'+p);
    const t=r.body.toString();
    const ifr=(t.match(/<iframe[^>]+src="([^"]+)"/)||[])[1];
    const opt=(t.match(/playerOption\s*=\s*\{[^}]*\}/)||[])[0];
    const hls=(t.match(/https?:\/\/[^"'\s]+\.m3u8[^"'\s]*/)||[])[0];
    console.log('\n',p,'iframe=',ifr,'hls=',hls,'opt=',opt);
  }
})();
