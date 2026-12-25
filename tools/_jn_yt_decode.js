const fs=require('fs');
const t=fs.readFileSync('E:/Home PC/NetworkTV/tools/_jn_yt_src_out.txt','utf8');
const blocks=t.split('=== ').slice(1);
for(const b of blocks){
  const id=b.slice(0,5);
  const m=b.match(/"data":"([^"]+)"/);
  if(!m){console.log(id,'no data');continue;}
  let s=m[1].replace(/^.. /,'');
  s=m[1].slice(2);
  try{
    const j=JSON.parse(Buffer.from(s,'base64').toString('utf8'));
    const src=(j.sourceLabels||[]).map(x=>x.source+' ['+x.qualityName+']');
    console.log(id,'|',src.join(' ; ')||'(空)');
  }catch(e){console.log(id,'decode fail',e.message)}
}