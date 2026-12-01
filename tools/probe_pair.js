const urls=[
 'http://110.72.84.44:808/hls/54/index.m3u8',
 'http://183.237.95.108:9901/tsfile/live/1013_1.m3u8?key=txiptv&playlive=1&authid=0'
];
(async()=>{
 for(const m3 of urls){
  try{
   const t0=Date.now();
   const txt=await (await fetch(m3)).text();
   const lines=txt.split(/\r?\n/);
   let dur=0,seg=null;
   for(const l of lines){ const m=l.match(/#EXTINF:([\d.]+)/); if(m)dur=parseFloat(m[1]); else if(l && !l.startsWith('#')){ seg=l.trim(); break; } }
   const su=seg.startsWith('http')?seg:new URL(seg,m3).toString();
   const s0=Date.now();
   const buf=await (await fetch(su)).arrayBuffer();
   const el=(Date.now()-s0)/1000;
   const mb=buf.byteLength/1048576;
   console.log(m3);
   console.log('  片='+mb.toFixed(2)+'MB 片长='+dur+'s 下载='+el.toFixed(2)+'s 吞吐='+(mb*8/el).toFixed(2)+'Mbps 需求='+(mb*8/dur).toFixed(2)+'Mbps alpha='+((mb*8/el)/(mb*8/dur)).toFixed(2)+' 列表片数='+lines.filter(l=>l&&!l.startsWith('#')).length);
  }catch(e){ console.log(m3+' ERR '+e.message); }
 }
})();
