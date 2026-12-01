const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const FF = 'G:/Home PC/NetworkTV/bin/ffmpeg.exe';
const OUT = process.argv[3] || 'fg2';
const D = 'C:/Users/fhaiy/AppData/Local/Doubao/User Data/Profile 2/.doubao/agent_mode/workspace/.sessions/38455496312682498/agents/m_0cwewdj8B8p/' + OUT;
fs.mkdirSync(D, { recursive: true });
const host = process.argv[2];
const base = `http://${host}/tsfile/live/`;
const from = +(process.argv[4]||1000), to = +(process.argv[5]||1111);
function frame(pid) {
  return new Promise(res => {
    const u = `${base}${pid}_1.m3u8?key=txiptv&playlive=1&authid=0`;
    const out = path.join(D, `g_${pid}.jpg`);
    const ch = spawn(FF, ['-hide_banner','-loglevel','error','-t','3','-i',u,'-frames:v','1','-vf','scale=320:180','-update','1','-y',out], { windowsHide: true });
    ch.on('exit', c => res({ pid, code: c, size: fs.existsSync(out) ? fs.statSync(out).size : 0 }));
    setTimeout(() => { try{ch.kill()}catch{}; res({ pid, code: 'timeout', size: fs.existsSync(out) ? fs.statSync(out).size : 0 }); }, 7000);
  });
}
(async () => {
  const pids = Array.from({length:to-from+1},(_,i)=>String(from+i).padStart(4,'0'));
  const CONC = 4; let i = 0; const results = [];
  async function worker(){ while(i < pids.length){ results.push(await frame(pids[i++])); } }
  await Promise.all(Array.from({length:CONC}, worker));
  results.sort((a,b)=>a.pid.localeCompare(b.pid));
  const ok = results.filter(r=>r.size>2000);
  console.log('ok', ok.length, '/', pids.length, host);
  fs.writeFileSync(path.join(D,'_list.txt'), results.map(r=>`${r.pid}\t${r.code}\t${r.size}`).join('\n'));
})();
