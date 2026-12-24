const https=require('https'),crypto=require('crypto'),fs=require('fs');
const K='6ca114a836ac7d73';
const t=Math.floor(Date.now()/1000);
const s=crypto.createHash('sha256').update(K+t).digest('hex');
https.get('https://pubmod.hntv.tv/program/getAuth/live/class/program/11/',{headers:{sign:s,timestamp:String(t),referer:'https://static.hntv.tv/kds/',ua:'okhttp/3.12.0'}},r=>{
  let b='';r.on('data',d=>b+=d);r.on('end',()=>{
    const j=JSON.parse(b);
    const c=j.find(x=>String(x.cid)==='152');
    const big=(c.streams||[]).filter(Boolean)[0];
    const now=(c.video_streams||[]).filter(Boolean)[0];
    fs.writeFileSync('G:/Home PC/NetworkTV/tools/_xc_big.txt',big);
    fs.writeFileSync('G:/Home PC/NetworkTV/tools/_xc_now.txt',now);
    console.log('BIG  '+big);
    console.log('NOW  '+now);
  });
}).on('error',e=>console.log('ERR',e.message));