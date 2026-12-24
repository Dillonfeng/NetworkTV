// 一次性补丁：tv_ui.html 卡顿判定加「时间轴重置」基线重建
const fs = require('fs');
const p = 'E:/Home PC/NetworkTV/tv_ui.html';
let s = fs.readFileSync(p, 'utf8');
const NL = s.includes('\r\n') ? '\r\n' : '\n';

const oldLine = "  if(ct>S.lastPos+0.3){S.lastPos=ct;S.lastPosAt=Date.now();S.stallSince=null;hideSpin();stallEnd();if(Date.now()-(S.lastRecov||0)>15000)S.recovCount=0;return;}";
const n = s.split(oldLine).length - 1;
console.log('锚点命中', n);
if (n !== 1) { console.log('终止'); process.exit(1); }

const add = [
  "  // 时间轴重置：转码会话被重建（ffmpeg 输出从 0 重新开始）或源切了后端时，ct 会退回小值，",
  "  // 而 S.lastPos 还停在旧位置，于是 ct>lastPos+0.3 永远不成立——画面其实在播，",
  "  // 却被判成「已经卡了 N 秒」，每秒重复计分、反复触发换源（日志刷屏）。按新 ct 重建基线，不计分。",
  "  if(ct<S.lastPos-5){S.lastPos=ct;S.lastPosAt=Date.now();S.stallSince=null;S._stallOpen=0;S._trStallN=0;S.recovCount=0;hideSpin();}",
  oldLine
].join(NL);

s = s.replace(oldLine, add);
fs.writeFileSync(p, s, 'utf8');
console.log('已写入，新长度', s.length);
