const fs=require('fs');
(async()=>{
 const url='http://110.72.84.44:808/ZHGXTV/index.php/Home/Index/index';
 const r=await fetch(url); const html=await r.text();
 fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\zhgxtv_list.html',html,'utf8');
 const re=/hls\/(\d+)\/index\.m3u8[^\n]*\n([^\n]*?<\/a>)/g;
 const map={}; let m;
 while((m=re.exec(html))){ const n=+m[1]; let name=m[2].replace(/<[^>]*>/g,'').replace(/&#xe652;/g,'').replace(/\uFEFF/g,'').replace(/&nbsp;/g,' ').trim(); if(name && !map[n]) map[n]=name; }
 const keys=Object.keys(map).map(Number).sort((a,b)=>a-b);
 console.log('count='+keys.length);
 keys.forEach(k=>console.log(k+' => '+map[k]));
 fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\zhgxtv_map.json',JSON.stringify(map,null,1),'utf8');
})();