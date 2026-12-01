const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
const s0=fs.readFileSync(P,'utf8'); const crlf=s0.indexOf('\r\n')>=0; let s=crlf?s0.replace(/\r\n/g,'\n'):s0;
const must=(a,b)=>{if(!s.includes(a))throw new Error('missing '+a.slice(0,40)); s=s.replace(a,b)};
must('  liveSyncDuration:10,\n  liveMaxLatencyDuration:30,','  liveSyncDuration:5,\n  liveMaxLatencyDuration:25,');
fs.writeFileSync(P, crlf?s.replace(/\n/g,'\r\n'):s,'utf8'); console.log('tv ok',s.length);
