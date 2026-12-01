const { execFile } = require('child_process');
const fs = require('fs');
const FF = 'G:\\Home PC\\NetworkTV\\bin\\ffmpeg.exe';
const HOST = 'http://110.72.84.44:808/hls/';
const IDS = [6, 7, 11, 13, 18, 24, 59, 61, 81, 129, 138, 201, 202, 204, 206, 220, 334, 1001, 1002, 1008, 1024, 1025, 1033];
function probe(id){
  return new Promise(resolve=>{
    const url = HOST + id + '/index.m3u8';
    execFile(FF, ['-hide_banner','-analyzeduration','2M','-probesize','2M','-i',url,'-t','6','-f','null','-'], {timeout:30000}, (err, so, se)=>{
      const out=(se||'')+(so||'');
      const v=/Video: (\w+).*?(\d{2,4}x\d{2,4})/.exec(out);
      const sp=/speed=\s*([\d.]+)x/.exec(out);
      resolve({id,url,codec:v?v[1]:null,size:v?v[2]:null,speed:sp?+sp[1]:0,ok:!!v&&!!sp});
    });
  });
}
(async()=>{
  const res=[];
  const q=IDS.slice();
  const workers=Array.from({length:6}, async()=>{
    while(q.length){
      const id=q.shift();
      const r=await probe(id);
      console.log(id+' => '+(r.ok? r.codec+' '+r.size+' '+r.speed+'x':'FAIL'));
      res.push(r);
    }
  });
  await Promise.all(workers);
  const map=JSON.parse(fs.readFileSync('G:\\Home PC\\NetworkTV\\data\\zhgxtv_map.json','utf8'));
  res.sort((a,b)=>a.id-b.id);
  res.forEach(r=>{ r.name=(map[r.id]||'').replace(/&#xe652;/g,'').trim(); });
  fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\zhgx_probe.json',JSON.stringify(res,null,1),'utf8');
  console.log('\n=== 结果 ===');
  res.forEach(r=>console.log(r.id+' '+r.name+' => '+(r.ok? r.codec+' '+r.size+' '+r.speed+'x':'FAIL')));
})();