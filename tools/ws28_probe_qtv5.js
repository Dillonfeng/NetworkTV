const https = require('https'), { spawn } = require('child_process');
const FF = 'G:/Home PC/NetworkTV/bin/ffmpeg.exe';
function get(u) {
  return new Promise(res => {
    const req = https.get(u, { headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.qtv.com.cn/' }, timeout: 8000 }, r => {
      let body='', bytes=0; r.on('data', d=>{bytes+=d.length;body+=d;}); r.on('end',()=>res({status:r.statusCode,bytes,body}));
    });
    req.on('timeout', ()=>{req.destroy();res({timeout:true});});
    req.on('error', e=>res({error:e.message}));
  });
}
(async () => {
  const base = 'https://video10.qtv.com.cn/drm/qtv1at/manifest.m3u8';
  const list = await get(base);
  console.log('manifest', list.status, list.bytes);
  const seg = list.body.split(/\r?\n/).find(l=>l&&!l.startsWith('#'));
  const segUrl = new URL(seg, base).href;
  console.log('seg', segUrl);
  const s = await get(segUrl);
  console.log('seg status', s.status || s.error || s.timeout, 'bytes', s.bytes);
  // ffmpeg probe
  const ch = spawn(FF, ['-hide_banner','-i',base,'-f','null','-'], { windowsHide:true });
  let err='';
  ch.stderr.on('data', d=>err+=d);
  ch.on('exit', c=>{
    const v=(err.match(/Video:\s*[^\n]*/)||[])[0];
    const a=(err.match(/Audio:\s*[^\n]*/)||[])[0];
    console.log('exit',c,'V=',v? v.replace(/^Video:\s*/,'').trim():'none','A=',a? a.replace(/^Audio:\s*/,'').trim():'none');
  });
  setTimeout(()=>{try{ch.kill()}catch{};},10000);
})();
