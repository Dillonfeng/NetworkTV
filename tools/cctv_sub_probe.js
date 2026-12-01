const http=require('http');
function get(u){return new Promise((res,rej)=>{http.get(u,r=>{let b=[];r.on('data',d=>b.push(d));r.on('end',()=>res({s:r.statusCode,t:Buffer.concat(b).toString('utf8')}));}).on('error',rej);});}
(async()=>{
 const master='https://ldocctvwbcdbyte.volcfcdn.com/ldocctvwbcd/cdrmldcctv2_1/index.m3u8?b=200-2100';
 const px='http://127.0.0.1:8321/proxy?u='+encodeURIComponent(master);
 const m=await get(px);
 console.log('MASTER',m.s,m.t.length);
 const subs=m.t.split(/\r?\n/).filter(l=>l&&!l.startsWith('#'));
 console.log('SUBS',subs.length); subs.slice(0,3).forEach(s=>console.log('  '+s.slice(0,120)));
 if(subs[0]){ const r=await get('http://127.0.0.1:8321'+(subs[0].startsWith('http')?subs[0].replace(/^http:\/\/127\.0\.0\.1:8321/,''):subs[0]));
  console.log('SUB1',r.s,r.t.slice(0,160).replace(/\n/g,' | ')); }
})();