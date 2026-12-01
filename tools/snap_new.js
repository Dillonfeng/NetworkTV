const fs=require('fs'),path=require('path'),{execFile}=require('child_process');
const FF='G:\\Home PC\\NetworkTV\\bin\\ffmpeg.exe';
const DIR=process.env.TEMP+'\\ntvscan';
fs.mkdirSync(DIR,{recursive:true});
const scan=JSON.parse(fs.readFileSync('G:\\Home PC\\NetworkTV\\data\\scan_20261129.json','utf8'));
const h=fs.readFileSync('G:\\Home PC\\NetworkTV\\tv_ui.html','utf8');
const known=new Set(); h.replace(/https?:\/\/[^"'\s|]+/g,function(m){known.add(m);return m;});
const items=[];
['112','183'].forEach(function(k){ (scan[k]||[]).forEach(function(x){ if(!known.has(x.u)) items.push({k:k,n:x.n,u:x.u}); }); });
console.error('新编号数 '+items.length);
let idx=0; const out=[];
function one(it){
  const f=path.join(DIR,it.k+'_'+it.n+'.jpg');
  return new Promise(function(resolve){
    execFile(FF,['-hide_banner','-y','-analyzeduration','2M','-probesize','2M','-i',it.u,'-frames:v','1','-vf','scale=384:-1','-q:v','4',f],{timeout:25000,maxBuffer:1<<22},function(e,so,se){
      var r='DEAD', fps='';
      var m=/Video:.*?,\s*(\d{2,4})x(\d{2,4})/.exec(se||''); if(m) r=m[1]+'x'+m[2];
      var fm=/(\d+(?:\.\d+)?)\s*fps/.exec(se||''); if(fm) fps=fm[1];
      var ok=fs.existsSync(f);
      resolve({k:it.k,n:it.n,u:it.u,res:ok?r:'DEAD',fps:fps,file:ok?f:''});
    });
  });
}
(async function(){
  var q=items.slice();
  async function wkr(){ while(q.length){ var it=q.shift(); var r=await one(it); out.push(r); idx++; if(idx%20===0) process.stderr.write('.'); } }
  await Promise.all(Array.from({length:6},wkr));
  out.sort(function(a,b){ return a.k.localeCompare(b.k)||a.n-b.n; });
  fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\snap_20261129.json',JSON.stringify(out,null,0),'utf8');
  console.error('\n抓到 '+out.filter(function(x){return x.res!=='DEAD';}).length+'/'+out.length);
})();