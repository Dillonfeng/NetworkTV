const https = require('https'), fs=require('fs'), path=require('path'), { spawn } = require('child_process');
const FF='G:/Home PC/NetworkTV/bin/ffmpeg.exe';
function getBuf(u) {
  return new Promise(res => {
    const req=https.get(u,{headers:{'User-Agent':'Mozilla/5.0','Referer':'https://www.qtv.com.cn/'}},r=>{
      const chunks=[];r.on('data',d=>chunks.push(d));r.on('end',()=>res({status:r.statusCode,buf:Buffer.concat(chunks)}));
    });
    req.on('error',e=>res({error:e.message}));req.on('timeout',()=>{req.destroy();res({timeout:true});});req.setTimeout(8000);
  });
}
(async()=>{
  const base='https://video10.qtv.com.cn/drm/qtv1at/manifest.m3u8';
  const list=await getBuf(base);
  const body=list.buf.toString();
  const seg=body.split(/\r?\n/).find(l=>l&&!l.startsWith('#'));
  const segUrl=new URL(seg,base).href;
  const s=await getBuf(segUrl);
  const out=path.join(__dirname,'qtv_seg.ts');
  fs.writeFileSync(out,s.buf);
  console.log('seg',s.status,'bytes',s.buf.length);
  const ch=spawn(FF,['-hide_banner','-i',out,'-f','null','-']);
  let err='';ch.stderr.on('data',d=>err+=d);
  ch.on('exit',c=>{
    const v=(err.match(/Video:\s*[^\n]*/)||[])[0];
    const a=(err.match(/Audio:\s*[^\n]*/)||[])[0];
    const r=(err.match(/Resolution\s*\d+x\d+/)||[])[0];
    console.log('exit',c,'V=',v?v.replace(/^Video:\s*/,'').trim():'none');
    console.log('A=',a?a.replace(/^Audio:\s*/,'').trim():'none',r||'');
  });
  setTimeout(()=>{try{ch.kill()}catch{};},8000);
})();
