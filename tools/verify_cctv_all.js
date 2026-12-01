const {execFileSync}=require('child_process'); const fs=require('fs');
const L=['CCTV-1','CCTV-2','CCTV-3','CCTV-4','CCTV-5','CCTV-5+','CCTV-6','CCTV-7','CCTV-8','CCTV-9','CCTV-10','CCTV-11','CCTV-12','CCTV-13','CCTV-14','CCTV-15','CCTV-16','CCTV-17'];
const out=[];
for(const n of L){
  let r=null;
  try{ const s=execFileSync('node',['tools\\shot.js',n,'45','vc_'+n],{encoding:'utf8',timeout:120000});
    const j=s.slice(s.indexOf('{'), s.lastIndexOf('}')+1); r=JSON.parse(j);
  }catch(e){ r={err:String(e.message).slice(0,60)}; }
  const ok = r&&r.vw>0&&r.ct>0&&r.fps8s>5;
  out.push({ch:n,vw:r&&r.vw,vh:r&&r.vh,ct:r&&r.ct,fps:r&&r.fps8s,buf:r&&r.buf,drop:r&&r.drop,src:r&&String(r.src||'').slice(0,70),ok:!!ok});
  console.log(n+' => '+(ok?'OK':'NO')+' '+ (r?r.vw+'x'+r.vh+' fps'+r.fps8s+' buf'+r.buf:''));
}
fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\cctv_check.json',JSON.stringify(out,null,1));
console.log('可播 '+out.filter(x=>x.ok).length+' / '+out.length);