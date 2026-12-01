const fs=require('fs');
const p='G:\\Home PC\\NetworkTV\\tv_ui.html';
let s=fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');
function rep(unique,next,label){
  const i=s.indexOf(unique);
  if(i<0) throw new Error('['+label+'] not found');
  if(s.indexOf(unique,i+1)>=0) throw new Error('['+label+'] not unique');
  s=s.slice(0,i)+next+s.slice(i+unique.length);
  console.log('OK',label);
}
// 1. S 状态加 trMode
rep('stallTimer:null,trRetry:0,',
    'stallTimer:null,trMode:false,trRetry:0,',
    'S.trMode init');

// 2. play 开头重置 trMode
rep('S.playStarted=false;S.netRetry=0;',
    'S.playStarted=false;S.netRetry=0;S.trMode=false;',
    'play reset trMode');

// 3. watchdog 超时与重试上限按转码台放宽
rep("if(el>=15000){S.playStarted=true;clearInterval(S.watchdog);showErr('无法连接 · 该频道源暂不可用');return}",
    "var wLimit=S.trMode?30000:15000; if(el>=wLimit){S.playStarted=true;clearInterval(S.watchdog);showErr('无法连接 · 该频道源暂不可用');return}",
    'watchdog limit');
rep("if(S.netRetry>=4){clearInterval(S.watchdog);S.playStarted=true;showErr('信号不稳定 · 自动重试失败');return}",
    "var wRetry=S.trMode?8:4; if(S.netRetry>=wRetry){clearInterval(S.watchdog);S.playStarted=true;showErr('信号不稳定 · 自动重试失败');return}",
    'watchdog retry');

// 4. 转码分支置 trMode=true
rep('if(needTranscode(c[5])){startTranscode(c[5]);startWatchdog();',
    'if(needTranscode(c[5])){S.trMode=true;startTranscode(c[5]);startWatchdog();',
    'tr branch trMode');

// 5. attachTr 冷启动重建等待 6s -> 20s
rep("S._trWatch=setTimeout(function(){",
    "S._trWatch=setTimeout(function(){",
    'watch marker');
rep("},6000);",
    "},20000);",
    'trWatch delay');

fs.writeFileSync(p,s);
console.log('written',s.length);
