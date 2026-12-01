const fs=require('fs'),cp=require('child_process');
const ROOT='G:\\Home PC\\NetworkTV';
const list=JSON.parse(fs.readFileSync(ROOT+'\\data\\verify_names.json','utf8')).names
 .filter(n=>!/^青岛/.test(n));
const out=[];
(async()=>{
 for(const n of list){
   const r=await new Promise(res=>{
     cp.execFile('node',[ROOT+'\\tools\\shot.js',n,'45','v_'+n.replace(/[^\w]/g,'')],{cwd:ROOT,timeout:90000,maxBuffer:2*1024*1024},(e,so)=>{
       let o={}; try{o=JSON.parse(so.slice(so.indexOf('{'),so.lastIndexOf('}')+1));}catch(x){}
       res({name:n,vw:o.vw||0,vh:o.vh||0,ct:o.ct||0,buf:o.buf==null?-1:o.buf,src:o.src||'',drop:o.drop||0});
     });
   });
   out.push(r);
   console.log((r.vw>0?'PLAY ':'NOIMG')+' '+r.name+' '+r.vw+'x'+r.vh+' ct='+r.ct+' buf='+r.buf+' '+String(r.src).slice(0,40));
   fs.writeFileSync(ROOT+'\\data\\verify_play.json',JSON.stringify(out,null,1),'utf8');
 }
 console.log('DONE');
})();