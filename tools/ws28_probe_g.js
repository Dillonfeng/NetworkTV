const { spawn } = require('child_process');
const FF = 'G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const base = 'http://183.237.95.108:9901/tsfile/live/';
const cands = [
  ['449','三沙卫视','1040'],
  ['439','辽宁卫视','1056'],
];
function probe(idx, name, pid) {
  return new Promise(res => {
    const u = `${base}${pid}_1.m3u8?key=txiptv&playlive=1&authid=0`;
    const ch = spawn(FF, ['-hide_banner','-i',u,'-f','null','-'], { windowsHide: true });
    let err='', done=false, t0=Date.now();
    const finish=(v,a,code)=>{if(!done){done=true;try{ch.kill()}catch{};res({idx,name,pid,ms:Date.now()-t0,v,a,code})}};
    ch.stderr.on('data', d => {
      err += d;
      const v=(err.match(/Video:\s*[^\n]*/)||[])[0];
      const a=(err.match(/Audio:\s*[^\n]*/)||[])[0];
      if(v) finish(v.replace(/^Video:\s*/,'').trim(),(a||'').replace(/^Audio:\s*/,'').trim(),'stream');
    });
    ch.on('exit', c => finish('exit','',c));
    setTimeout(()=>finish('timeout','',''),10000);
  });
}
(async () => {
  for (const [idx,name,pid] of cands) {
    const r = await probe(idx,name,pid);
    const c = /hevc|h265/i.test(r.v||'')?'HEVC':(/h264/i.test(r.v||'')?'H264':'?');
    console.log(`${r.idx}\t${r.name}\t${pid}\t${c}\t${r.ms}ms\tV=${r.v}\tA=${r.a}`);
  }
})();
