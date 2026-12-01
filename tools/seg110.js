const http=require('http');
const UA='okhttp/3.12.13';
function get(u,hdr){return new Promise((res,rej)=>{const r=http.get(u,{headers:Object.assign({'User-Agent':UA,'Accept':'*/*'},hdr)},x=>{let b=[];x.on('data',d=>b.push(d));x.on('end',()=>res({s:x.statusCode,h:x.headers,b:Buffer.concat(b)}));});r.on('error',rej);});}
(async()=>{
 const m=await get('http://110.72.84.44:808/hls/97/index.m3u8');
 const t=m.b.toString('utf8');
 const segs=t.split(/\r?\n/).filter(l=>l.includes('.ts'));
 console.log('segs',segs.length,segs[0]);
 const base='http://110.72.84.44:808/hls/97/';
 const su=(segs[0].startsWith('http')?segs[0]:base+segs[0].replace(/^\.\//,''));
 const r=await get(su,{'Range':'bytes=0-524287'});
 console.log('range',r.s,r.h['content-range'],'len',r.b.length);
 const sw=Date.now(); const f=await get(su); const s=(Date.now()-sw)/1000;
 console.log('full',f.b.length,'bytes',s.toFixed(2),'s =',(f.b.length*8/s/1e6).toFixed(2),'Mbps');
 const sw2=Date.now();
 const half=await Promise.all([get(su,{'Range':'bytes=0-262143'}),get(su,{'Range':'bytes=262144-524287'}),get(su,{'Range':'bytes=0-524287'})]);
 const s2=(Date.now()-sw2)/1000;
 console.log('par3 status',half.map(x=>x.s).join(','),'total',half.reduce((a,x)=>a+x.b.length,0),'in',s2.toFixed(2),'s =',(half.reduce((a,x)=>a+x.b.length,0)*8/s2/1e6).toFixed(2),'Mbps');
})();