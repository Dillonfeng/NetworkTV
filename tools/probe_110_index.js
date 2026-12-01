const http=require('http');
const HOST='http://110.72.84.44:808';
function get(u,to){return new Promise(r=>{const q=http.get(u,{timeout:to},res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>r({code:res.statusCode,body:d})).on('error',()=>r({code:0}));});q.on('timeout',()=>{q.destroy();r({code:0})});q.on('error',()=>r({code:0}));});}
(async()=>{
  const out=[];
  let idx=1;
  async function worker(){
    while(true){ const n=idx++; if(n>130) return;
      const r=await get(HOST+'/hls/'+n+'/index.m3u8',4000);
      if(r.code===200 && /#EXTINF/.test(r.body)){ out.push(n); }
    }
  }
  await Promise.all(Array.from({length:10},worker));
  out.sort((a,b)=>a-b);
  console.log('可用编号('+out.length+'): '+out.join(','));
  require('fs').writeFileSync('G:\\Home PC\\NetworkTV\\data\\idx110.json',JSON.stringify(out));
})();