const fs = require('fs');
const MAIN = 'G:/Home PC/NetworkTV/main.js';
const HTML = 'G:/Home PC/NetworkTV/tv_ui.html';
let main = fs.readFileSync(MAIN, 'utf8');
let html = fs.readFileSync(HTML, 'utf8').replace(/\r\n/g, '\n');
const changes = [];

function rep(buf, name, oldStr, newStr) {
  if (buf.indexOf(oldStr) === -1) { console.error('MISS', name); process.exit(1); }
  if (buf.split(oldStr).length - 1 > 1) { console.error('DUP', name); process.exit(1); }
  return buf.replace(oldStr, newStr);
}

// ---- main.js：重编码不再上采样到 1080p，降到 720p/2.5Mbps，减轻编码负担 ----
main = rep(main, 'main vargs scale/bitrate',
"'-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease',\n       '-g', '50', '-profile:v', 'high', '-b:v', '4000k', '-maxrate', '4000k', '-bufsize', '8000k'",
"'-vf', 'scale=1280:720:force_original_aspect_ratio=decrease',\n       '-g', '50', '-profile:v', 'high', '-b:v', '2500k', '-maxrate', '2500k', '-bufsize', '4000k'");
changes.push('main vargs');

// ---- main.js：HLS 分片列表 5 -> 10（保留约 20s 窗口，前端可攒更深缓冲）----
main = rep(main, 'main hls list size',
"'-f', 'hls', '-hls_time', '2', '-hls_list_size', '5',",
"'-f', 'hls', '-hls_time', '2', '-hls_list_size', '10',");
changes.push('main hls list');

// ---- main.js：输入加 genpts，缓解时间戳抖动 ----
main = rep(main, 'main fflags',
"'-analyzeduration', '2M', '-probesize', '2M',\n    '-i', url,",
"'-analyzeduration', '2M', '-probesize', '2M',\n    '-fflags', '+genpts',\n    '-i', url,");
changes.push('main fflags');

// ---- 前端：放宽直播滞后，允许多积压缓冲抗抖动 ----
html = rep(html, 'html live sync',
"liveSyncDurationCount:3,\n  liveMaxLatencyDurationCount:6,",
"liveSyncDurationCount:5,\n  liveMaxLatencyDurationCount:12,\n  liveSyncStabilization:'safe',");
changes.push('html live sync');

// ---- 前端：watchdog 欠载判定 + 出画后自愈提速 8s -> 5s ----
const oldWd =
"S.stallTimer=setInterval(function(){\n  if(S.screen!=='player'||S.cur<0||!S.playStarted)return;\n  var ct=video.currentTime||0;\n  if(ct>(S.lastPos||0)){S.lastPos=ct;S.lastPosAt=Date.now();S.stallSince=null;return;}\n  if(video.readyState>=3&&!video.paused){S.stallSince=null;return;}\n  if(!S.stallSince)S.stallSince=Date.now();\n  var stallMs=Date.now()-S.stallSince;\n  var threshold=video.videoWidth>0?8000:12000;\n  if(stallMs<threshold)return;";
const newWd =
"S.stallTimer=setInterval(function(){\n  if(S.screen!=='player'||S.cur<0||!S.playStarted)return;\n  var ct=video.currentTime||0;\n  var buf=-1;try{if(video.buffered&&video.buffered.length)buf=video.buffered.end(video.buffered.length-1)-ct;}catch(e){}\n  if(ct>(S.lastPos||0)){S.lastPos=ct;S.lastPosAt=Date.now();S.stallSince=null;return;}\n  if(video.readyState>=3&&!video.paused&&buf>2){S.stallSince=null;return;}\n  if(!S.stallSince)S.stallSince=Date.now();\n  var stallMs=Date.now()-S.stallSince;\n  var threshold=video.videoWidth>0?5000:12000;\n  if(stallMs<threshold)return;";
html = rep(html, 'html watchdog', oldWd, newWd);
changes.push('html watchdog');

fs.writeFileSync(MAIN, main, 'utf8');
fs.writeFileSync(HTML, html, 'utf8');
console.log('patched changes=' + changes.length + ': ' + changes.join(', '));
