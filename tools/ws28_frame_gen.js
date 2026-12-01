const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const FF = 'G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const OUT = 'C:/Users/fhaiy/AppData/Local/Doubao/User Data/Profile 2/.doubao/agent_mode/workspace/.sessions/38455496312682498/agents/m_0cwewdj8B8p';
const host = process.argv[2] || '183.237.95.108:9901';
const base = `http://${host}/tsfile/live/`;
const pids = process.argv.slice(3);
function frame(pid) {
  return new Promise(res => {
    const u = `${base}${pid}_1.m3u8?key=txiptv&playlive=1&authid=0`;
    const tag = host.replace(/[:.]/g,'_') + '_' + pid;
    const out = path.join(OUT, `f_${tag}.jpg`);
    const ch = spawn(FF, ['-hide_banner','-loglevel','error','-t','4','-i',u,'-frames:v','1','-update','1','-y',out], { windowsHide: true });
    ch.on('exit', c => res({ pid, code: c, size: fs.existsSync(out) ? fs.statSync(out).size : 0 }));
    setTimeout(() => { try{ch.kill()}catch{}; res({ pid, code: 'timeout', size: fs.existsSync(out) ? fs.statSync(out).size : 0 }); }, 8000);
  });
}
(async () => { for (const p of pids) console.log(await frame(p)); })();
