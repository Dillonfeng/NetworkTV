const fs = require('fs');
const ROOT = 'G:/Home PC/NetworkTV';
let html = fs.readFileSync(ROOT + '/tv_ui.html', 'utf8');
html = html.replace(/\r\n/g, '\n');
let changes = 0;
function rep(oldS, newS, label) {
  if (!html.includes(oldS)) { console.error('NOT FOUND:', label); process.exit(1); }
  html = html.replace(oldS, newS);
  changes++;
  console.log('patched:', label);
}

// A. 缓冲加厚 + 分片/列表重试
rep(
`  maxBufferLength:12,
  maxMaxBufferLength:20,
  fragLoadingTimeOut:20000,`,
`  maxBufferLength:30,
  maxMaxBufferLength:60,
  backBufferLength:30,
  fragLoadingMaxRetry:4,
  manifestLoadingMaxRetry:3,
  levelLoadingMaxRetry:3,
  fragLoadingRetryDelay:1000,
  fragLoadingTimeOut:20000,`,
'buffer + retry config');

// B. S 状态字段
rep(
`numTimer:null,hiding:null};`,
`numTimer:null,hiding:null,stallSince:null,stallTimer:null,trRetry:0};`,
'S state fields');

// C. play() 切台先停旧转码会话
rep(
` var sp=$('spinner');sp.style.display='grid';clearErr();
 // 清理上一个播放器
 if(hls){try{hls.destroy()}catch(e){}hls=null}`,
` var sp=$('spinner');sp.style.display='grid';clearErr();
 stopTranscode();trRetry=0;
 // 清理上一个播放器
 if(hls){try{hls.destroy()}catch(e){}hls=null}`,
'play stops old transcode');

// D. attachTr 错误恢复 + restartTr
rep(
`function attachTr(url){
  hls=newHls();hls.loadSource(url);hls.attachMedia(video);
  hls.on(Hls.Events.MANIFEST_PARSED,function(){video.play().catch(function(){video.play().catch(function(){})})});
  hls.on(Hls.Events.ERROR,function(e,d){if(d&&d.fatal&&d.type===Hls.ErrorTypes.MEDIA_ERROR){clearErr();showErr('转码失败 · '+url)}});
}`,
`function attachTr(url){
  trRetry=0;
  hls=newHls();hls.loadSource(url);hls.attachMedia(video);
  hls.on(Hls.Events.MANIFEST_PARSED,function(){video.play().catch(function(){video.play().catch(function(){})})});
  hls.on(Hls.Events.ERROR,function(e,d){
    if(!(d&&d.fatal))return;
    if(d.type===Hls.ErrorTypes.NETWORK_ERROR){
      trRetry++;
      if(trRetry>=5){restartTr();return;}
      var wait=Math.min(8000,1000*Math.pow(2,trRetry-1));
      setTimeout(function(){try{hls&&hls.startLoad()}catch(x){}},wait);
    }else if(d.type===Hls.ErrorTypes.MEDIA_ERROR){
      if(trRetry<=2){try{hls.recoverMediaError()}catch(x){}}
      else{restartTr();}
    }
  });
}
function restartTr(){
  var url=trOrig;
  if(!url)return;
  try{if(hls){hls.destroy();hls=null}}catch(e){}
  stopTranscode();
  setTimeout(function(){startTranscode(url)},600);
}
function recoverCurrent(){
  if(S.cur<0)return;
  var c=CH[S.cur];if(!c)return;
  if(needTranscode(c[5])){restartTr();}
  else if(hls){try{hls.recoverMediaError()}catch(e){}try{hls.startLoad()}catch(e){}}
}`,
'attachTr recovery + restartTr + recoverCurrent');

// E. 卡顿事件标记 + 自愈轮询
rep(
`video.addEventListener('playing',markStarted);
video.addEventListener('canplay',markStarted);
video.addEventListener('waiting',showSpin);
video.addEventListener('stalled',showSpin);`,
`video.addEventListener('playing',function(){S.stallSince=null;markStarted()});
video.addEventListener('canplay',markStarted);
video.addEventListener('waiting',function(){S.stallSince=S.stallSince||Date.now();showSpin()});
video.addEventListener('stalled',function(){S.stallSince=S.stallSince||Date.now();showSpin()});
S.stallTimer=setInterval(function(){
  if(S.screen!=='player'||S.cur<0||!S.playStarted)return;
  if(video.readyState>=3){S.stallSince=null;return;}
  if(S.stallSince&&Date.now()-S.stallSince>12000){S.stallSince=null;recoverCurrent();}
},1000);`,
'stall watchdog');

fs.writeFileSync(ROOT + '/tv_ui.html', html, 'utf8');
console.log('frontend patched, changes=' + changes);
