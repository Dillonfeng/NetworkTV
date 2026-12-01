const fs=require('fs'),cp=require('child_process'),path=require('path');
const ROOT='G:\\Home PC\\NetworkTV';
const FF=path.join(ROOT,'bin','ffmpeg.exe');
let h=fs.readFileSync(path.join(ROOT,'tv_ui.html'),'utf8').replace(/\r\n/g,'\n');
const i=h.indexOf('var CH=['); const s=h.indexOf('[',i); let d=0,j=s,inStr=false,q='';
for(;j<h.length;j++){const c=h[j]; if(inStr){ if(c==='\\'){j++;continue;} if(c===q)inStr=false; continue;} if(c==='"'||c==="'"){inStr=true;q=c;continue;} if(c==='[')d++; else if(c===']'){d--; if(d===0){j++;break;}}}
const CH=eval(h.slice(s,j));
const jobs=[];
CH.forEach(c=>{ String(c[5]).split('|').forEach(u=>{ if(u) jobs.push({name:c[0],url:u}); }); });
function probe(x){return new Promise(res=>{
 const a=['-hide_banner','-loglevel','info','-analyzeduration','1M','-probesize','1M','-i',x.url,'-t','2','-map','0:v?','-f','null','-'];
 const p=cp.spawn(FF,a,{windowsHide:true});
 let o=''; const t=setTimeout(()=>{try{p.kill()}catch(e){}},14000);
 p.stdout.on('data',b=>o+=b); p.stderr.on('data',b=>o+=b);
 p.on('close',()=>{clearTimeout(t);
   const v=/Video: ([a-z0-9]+).*?, (\d+)x(\d+)/.exec(o);
   const fm=[...o.matchAll(/frame=\s*(\d+)/g)].map(m=>+m[1]);
   const maxf=fm.length?Math.max(...fm):0;
   res(Object.assign({},x,{vid:!!v,codec:v?v[1]:'',w:v?+v[2]:0,h:v?+v[3]:0,frames:maxf,
     noframe:(o.match(/no frame/g)||[]).length, e404:(o.match(/404/g)||[]).length}));
 });
});}
(async()=>{
 const out=[]; let idx=0;
 const N=6;
 async function worker(){ while(idx<jobs.length){ const k=idx++; out.push(await probe(jobs[k])); } }
 await Promise.all(Array.from({length:N},worker));
 fs.writeFileSync(path.join(ROOT,'data','health_20261129.json'),JSON.stringify(out,null,1),'utf8');
 const bad=out.filter(r=>!r.vid||r.frames===0);
 const audioOnly=out.filter(r=>r.vid&&r.frames===0);
 console.log('total',out.length,'bad',bad.length,'audioOnly',audioOnly.length);
 audioOnly.slice(0,60).forEach(r=>console.log('AONLY '+r.name+' '+r.url.slice(0,50)));
 bad.slice(0,60).forEach(r=>console.log('DEAD  '+r.name+' '+r.url.slice(0,50)));
})();