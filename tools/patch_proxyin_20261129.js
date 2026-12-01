const fs=require('fs');
const M='G:\\Home PC\\NetworkTV\\main.js';
let m=fs.readFileSync(M,'utf8'); const crlf=m.includes('\r\n'); if(crlf) m=m.replace(/\r\n/g,'\n');
function rep(a,b,tag){ if(m.indexOf(a)<0){console.log('MISS '+tag);return;} m=m.replace(a,b); console.log('OK '+tag); }
// 高码率 5 秒分片源（108 节点等）：让 ffmpeg 的输入经本机代理，分片下载才能多连接并拉
rep(`  const s = { id, url, proc: null, dir: null, playlist: null, lastUsed: Date.now(), dead: false, stopped: false, retries: 0 };`,
`  const viaProxy = /183\\.237\\.95\\.108|183\\.239\\.248\\.218|218\\.13\\.138\\.139/.test(url);
  const inputUrl = viaProxy ? ('http://127.0.0.1:8321/proxy?u=' + encodeURIComponent(url)) : url;
  const s = { id, url, proc: null, dir: null, playlist: null, lastUsed: Date.now(), dead: false, stopped: false, retries: 0 };`,'viaProxy');
rep(`      '-i', url,
      '-map', '0:v?', '-map', '0:a?',`,
`      '-i', inputUrl,
      '-map', '0:v?', '-map', '0:a?',`,'inputUrl');
fs.writeFileSync(M, crlf?m.replace(/\n/g,'\r\n'):m,'utf8');