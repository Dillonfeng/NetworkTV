const http=require('http');
const get=u=>new Promise((res,rej)=>{http.get(u,r=>{let b=[];r.on('data',d=>b.push(d));r.on('end',()=>res(Buffer.concat(b).toString('utf8')));}).on('error',rej);});
(async()=>{
 const m=await get('http://127.0.0.1:8321/proxy?u='+encodeURIComponent('https://ldocctvwbcdbyte.volcfcdn.com/ldocctvwbcd/cdrmldcctv2_1/index.m3u8?b=200-2100'));
 console.log(m);
})();