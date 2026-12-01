const fs = require('fs');
const F = 'G:/Home PC/NetworkTV/tv_ui.html';
let html = fs.readFileSync(F, 'utf8').replace(/\r\n/g, '\n');
const changes = [];

function rep(name, oldStr, newStr) {
  if (html.indexOf(oldStr) === -1) { console.error('MISS', name); process.exit(1); }
  if (html.split(oldStr).length - 1 > 1) { console.error('DUP', name); process.exit(1); }
  html = html.replace(oldStr, newStr);
  changes.push(name);
}

// 1) S 状态对象增加进度基准与恢复计数字段
rep('S fields',
"hiding:null,stallSince:null,stallTimer:null,trRetry:0};",
"hiding:null,stallSince:null,stallTimer:null,trRetry:0,lastPos:0,lastPosAt:null,recovCount:0,lastRecov:0};");

// 2) restartTr 重置转码重试计数
rep('restartTr reset retry',
"function restartTr(){\n  var url=trOrig;\n  if(!url)return;\n  try{if(hls){hls.destroy();hls=null}}catch(e){}\n  stopTranscode();\n  setTimeout(function(){startTranscode(url)},600);\n}",
"function restartTr(){\n  var url=trOrig;\n  if(!url)return;\n  trRetry=0;\n  try{if(hls){hls.destroy();hls=null}}catch(e){}\n  stopTranscode();\n  setTimeout(function(){startTranscode(url)},600);\n}");

// 3) 重写 stall watchdog：进度停滞判定 + 连续恢复上限
rep('stall watchdog',
"S.stallTimer=setInterval(function(){\n  if(S.screen!=='player'||S.cur<0||!S.playStarted)return;\n  if(video.readyState>=3){S.stallSince=null;return;}\n  if(S.stallSince&&Date.now()-S.stallSince>12000){S.stallSince=null;recoverCurrent();}\n},1000);",
"S.stallTimer=setInterval(function(){\n  if(S.screen!=='player'||S.cur<0||!S.playStarted)return;\n  var ct=video.currentTime||0;\n  if(ct>(S.lastPos||0)){S.lastPos=ct;S.lastPosAt=Date.now();S.stallSince=null;return;}\n  if(video.readyState>=3&&!video.paused){S.stallSince=null;return;}\n  if(!S.stallSince)S.stallSince=Date.now();\n  var stallMs=Date.now()-S.stallSince;\n  var threshold=video.videoWidth>0?8000:12000;\n  if(stallMs<threshold)return;\n  if(Date.now()-S.lastRecov<30000){S.recovCount++;}else{S.recovCount=0;}\n  if(S.recovCount>=3){S.stallSince=null;showErr('无法连接 · 该频道源暂不可用');return;}\n  S.lastRecov=Date.now();S.stallSince=null;recoverCurrent();\n},1000);");

// 4) play 切台时重置进度基准与恢复计数
rep('play reset state',
"stopTranscode();trRetry=0;",
"stopTranscode();trRetry=0;S.lastPos=0;S.lastPosAt=null;S.recovCount=0;S.lastRecov=0;");

fs.writeFileSync(F, html, 'utf8');
console.log('watchdog patched, changes=' + changes.length + ': ' + changes.join(', '));
