const { spawn } = require('child_process');
const fs=require('fs'),path=require('path'),os=require('os');
const FF='G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const url='http://112.27.5.218:9901/tsfile/live/faacts/0138_1.m3u8?key=txiptv&playlive=1&authid=0';
const dir=path.join(os.tmpdir(),'trbench_a');
fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
const seg=path.join(dir,'seg%03d.ts'), pl=path.join(dir,'index.m3u8');
const args=['-hide_banner','-loglevel','error','-user_agent','Mozilla/5.0',
  '-reconnect','1','-reconnect_streamed','1','-reconnect_delay_max','5','-reconnect_at_eof','1',
  '-analyzeduration','2M','-probesize','2M','-fflags','+genpts','-i',url,
  '-map','0:v?','-map','0:a?',
  '-c:v','libx264','-preset','ultrafast','-tune','zerolatency','-pix_fmt','yuv420p',
  '-vf','scale=1280:720:force_original_aspect_ratio=decrease','-g','50','-profile:v','high',
  '-b:v','2500k','-maxrate','2500k','-bufsize','4000k',
  '-c:a','aac','-b:a','128k','-ar','48000','-ac','2',
  '-f','hls','-hls_time','2','-hls_list_size','10','-hls_flags','delete_segments+append_list+omit_endlist',
  '-hls_segment_filename',seg,pl];
const ch=spawn(FF,args,{windowsHide:true});
let err='';ch.stderr.on('data',d=>err+=d);
const t0=Date.now();
const iv=setInterval(()=>{
  try{
    const segs=fs.readdirSync(dir).filter(x=>x.endsWith('.ts'));
    const sizes=segs.map(s=>fs.statSync(path.join(dir,s)).size);
    const pl2=fs.existsSync(pl)?fs.readFileSync(pl,'utf8'):'';
    const tm=(pl2.match(/EXT-X-PROGRAM-DATE-TIME[^\n]*/)||[])[0];
    console.log(`t=${Math.round((Date.now()-t0)/1000)}s segs=${segs.length} latest=${segs[segs.length-1]||'-'} bytes=${sizes.reduce((a,b)=>a+b,0)}`);
  }catch(e){console.log('poll err',e.message)}
},3000);
setTimeout(()=>{clearInterval(iv);try{ch.kill('SIGKILL')}catch{};
  const v=(err.match(/Video:\s*[^\n]*/)||[])[0];const a=(err.match(/Audio:\s*[^\n]*/)||[])[0];
  console.log('\nV=',v?v.replace(/^Video:\s*/,'').trim():'none');
  console.log('A=',a?a.replace(/^Audio:\s*/,'').trim():'none');
  console.log('stderr tail:',err.slice(-500).replace(/\s+/g,' '));
  fs.rmSync(dir,{recursive:true,force:true});
},30000);
