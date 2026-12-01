const { spawn } = require('child_process');
const FF='G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const url='http://112.27.5.218:9901/tsfile/live/faacts/0138_1.m3u8?key=txiptv&playlive=1&authid=0';
function run(label, args){
  return new Promise(res=>{
    const ch=spawn(FF,['-hide_banner','-reconnect','1','-reconnect_streamed','1','-reconnect_delay_max','5',...args,url,'-f','null','-'],{windowsHide:true});
    let err='',frames=0,t0=Date.now();
    ch.stderr.on('data',d=>{err+=d;});
    ch.stdout.on('data',()=>{frames++;});
    const timer=setTimeout(()=>{try{ch.kill('SIGKILL')}catch{};finish();},30000);
    function finish(){clearTimeout(timer);
      const v=(err.match(/Video:\s*[^\n]*/)||[])[0];
      const a=(err.match(/Audio:\s*[^\n]*/)||[])[0];
      const fps=(err.match(/fps:\s*[0-9.]+/)||[])[0];
      const time=(err.match(/time=\s*([0-9:.]+)/)||[])[1];
      console.log(`\n[${label}] exit=${ch.exitCode} elapsed=${Date.now()-t0}ms outtime=${time||'?'} ${fps||''}`);
      console.log('  V=',v?v.replace(/^Video:\s*/,'').trim():'none');
      console.log('  A=',a?a.replace(/^Audio:\s*/,'').trim():'none');
      res();
    }
    ch.on('exit',c=>{finish();});
  });
}
(async()=>{
  await run('copy',['-c','copy']);
  await run('x264-2500k',['-c:v','libx264','-b:v','2500k','-maxrate','2500k','-bufsize','4000k','-c:a','aac','-b:a','128k']);
})();
