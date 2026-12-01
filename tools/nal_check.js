const fs=require('fs');
(async function(){
 const m3='http://183.237.95.108:9901/tsfile/live/1014_1.m3u8?key=txiptv&playlive=1&authid=0';
 const t=await (await fetch(m3)).text();
 const seg=t.split('\n').filter(function(l){return /^live_/.test(l);})[1];
 const u='http://183.237.95.108:9901/tsfile/live/'+seg;
 const b=Buffer.from(await (await fetch(u)).arrayBuffer());
 console.log('seg',seg,'size',b.length);
 let counts={pat:0,pmt:0,sps:0,pps:0,idr:0,sei:0};
 for(let i=0;i+4<b.length;i++){
  if(b[i]===0&&b[i+1]===0&&b[i+2]===1){ const t2=b[i+3]&0x1f; if(t2===7)counts.sps++; if(t2===8)counts.pps++; if(t2===5)counts.idr++; if(t2===6)counts.sei++; }
  if(b[i]===0x47&&(i%188)===0) counts.pat++;
 }
 console.log(JSON.stringify(counts));
})();