const https=require('https'),crypto=require('crypto');
const K='6ca114a836ac7d73';
function get(url){return new Promise(res=>{
  const t=Math.floor(Date.now()/1000);
  const s=crypto.createHash('sha256').update(K+t).digest('hex');
  https.get(url,{headers:{sign:s,timestamp:String(t),referer:'https://static.hntv.tv/kds/',ua:'okhttp/3.12.0'}},r=>{
    let b='';r.on('data',d=>b+=d);r.on('end',()=>res(b));
  }).on('error',e=>res('ERR '+e.message));
});}
(async()=>{
  for(const p of [11,6]){
    const raw=await get('https://pubmod.hntv.tv/program/getAuth/live/class/program/'+p+'/');
    let j;try{j=JSON.parse(raw)}catch(e){console.log('program'+p+' parse fail');continue}
    console.log('=== program '+p+' 条目='+j.length+' ===');
    j.forEach(x=>{
      const st=(x.streams||[]).filter(Boolean);
      const vs=(x.video_streams||[]).filter(Boolean);
      console.log('  cid='+x.cid+' name='+x.name+'  streams='+st.length+' video='+vs.length);
      st.forEach((v,i)=>console.log('     s'+i+': '+v.slice(0,120)));
      vs.forEach((v,i)=>console.log('     v'+i+': '+v.slice(0,120)));
    });
    console.log('');
  }
})();