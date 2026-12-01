const fs=require('fs'),cp=require('child_process');
const ROOT='G:\\Home PC\\NetworkTV', FF=ROOT+'\\bin\\ffmpeg.exe';
const all=JSON.parse(fs.readFileSync(ROOT+'\\data\\health_20261129.json','utf8'));
const bad=all.filter(r=>!r.vid||r.frames===0);
function probe(x){return new Promise(res=>{
 const hdr='referer: https://www.qtv.com.cn/\r\norigin: https://www.qtv.com.cn\r\n';
 const a=['-hide_banner','-loglevel','info','-user_agent','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36','-headers',hdr,'-analyzeduration','2M','-probesize','2M','-i',x.url,'-t','3','-map','0:v?','-f','null','-'];
 const p=cp.spawn(FF,a,{windowsHide:true}); let o='';
 const t=setTimeout(()=>{try{p.kill()}catch(e){}},16000);
 p.stdout.on('data',b=>o+=b); p.stderr.on('data',b=>o+=b);
 p.on('close',()=>{clearTimeout(t);const fm=[...o.matchAll(/frame=\s*(\d+)/g)].map(m=>+m[1]);
   const v=/Video: ([a-z0-9]+).*?, (\d+)x(\d+)/.exec(o);
   res(Object.assign({},x,{vid2:!!v,w2:v?+v[2]:0,h2:v?+v[3]:0,f2:fm.length?Math.max(...fm):0,
     e:(o.match(/(404|403|401|not found|Forbidden)/i)||[]).length}));});});}
(async()=>{let i=0,out=[];async function w(){while(i<bad.length){const k=i++;out.push(await probe(bad[k]));}}
 await Promise.all(Array.from({length:6},w));
 fs.writeFileSync(ROOT+'\\data\\health_retest.json',JSON.stringify(out,null,1),'utf8');
 const rev=out.filter(r=>r.vid2&&r.f2>3), still=out.filter(r=>!(r.vid2&&r.f2>3));
 console.log('重测',out.length,'带浏览器头后可解',rev.length,'仍不可解',still.length);
 rev.forEach(r=>console.log('REVIVE '+r.name+' '+r.w2+'x'+r.h2+' '+r.url.slice(0,44)));
})();