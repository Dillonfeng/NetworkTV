const fs = require('fs');
const p = 'e:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(p, 'utf8');
const before = s;

// A) 撤掉默认转码白名单里的高码率源（默认走 /proxy，启动快）
const oldHosts = 'var TR_HOSTS=["74.91.26.218","192.187.123.50","107.150.50.82","38.75.136.137","63.141.230.178","mgtv.com",';
const newHosts = 'var TR_HOSTS=["mgtv.com",';
if (!s.includes(oldHosts)) { console.log('A_NOT_FOUND'); process.exit(1); }
s = s.replace(oldHosts, newHosts);

// B) play() 里重置转码兜底标记
const oldPlay = "S.trMode=false;if(!keepSrc)S.srcIdx=0;";
const newPlay = "S.trMode=false;S.trTried=false;if(!keepSrc)S.srcIdx=0;";
if (!s.includes(oldPlay)) { console.log('B_NOT_FOUND'); process.exit(1); }
s = s.replace(oldPlay, newPlay);

// C) 卡顿恢复失败 2 次后自动切转码兜底（牺牲启动延迟换流畅）
const oldStall = "  if(S.recovCount>=3){S.stallSince=null;if(tryNextSrc('stall'))return;showErr('无法连接 · 该频道源暂不可用');return;}";
const newStall = [
  "  // 换源/恢复都试过仍卡 → 判定该源带宽喂不动当前码率，切本地转码降码率兜底",
  "  if(S.recovCount>=2&&!S.trTried&&!S.trMode){",
  "    S.trTried=true;S.stallSince=null;S.recovCount=0;S.trMode=true;",
  "    console.log('[stall] 连续卡顿，切本地转码兜底');showSpin();",
  "    startTranscode(curSrc());return;",
  "  }",
  "  if(S.recovCount>=3){S.stallSince=null;if(tryNextSrc('stall'))return;showErr('无法连接 · 该频道源暂不可用');return;}",
].join('\n');
if (!s.includes(oldStall)) { console.log('C_NOT_FOUND'); process.exit(1); }
s = s.replace(oldStall, newStall);

if (s === before) { console.log('NO_CHANGE'); process.exit(1); }
fs.writeFileSync(p, s, 'utf8');
console.log('UI: default px + auto-transcode fallback on stall');
