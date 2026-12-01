const https=require('https'),fs=require('fs'),path=require('path');
const base='https://www.qtv.com.cn/shouye/js/DHYPlayer/';
const chunks={3:'e461fa64',4:'8083d774',5:'cfeabf05',6:'ffb21fed'};
function get(u){return new Promise(res=>{const req=https.get(u,{headers:{'User-Agent':'Mozilla/5.0','Referer':'https://www.qtv.com.cn/'}},r=>{const c=[];r.on('data',d=>c.push(d));r.on('end',()=>res({status:r.statusCode,buf:Buffer.concat(c)}));});req.on('error',e=>res({error:e.message}));req.setTimeout(10000);});}
(async()=>{
  for(const [n,h] of Object.entries(chunks)){
    const u=base+`chunk.${h}.min.js`;
    const r=await get(u);
    const f=path.join(__dirname,`qtv_chunk${n}.js`);
    if(r.buf)fs.writeFileSync(f,r.buf);
    console.log('chunk',n,u,r.status||r.error,'len',r.buf?r.buf.length:0);
  }
})();
