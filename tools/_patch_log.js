// 在 play() 关键节点注入 console.log，定位到底卡在哪
const fs = require('fs');
let t = fs.readFileSync('tv_ui.html', 'utf8');

const patches = [
  // 1. play() 入口
  { old: 'function play(i){var c=CH[i];S.cur=i;S.screen=\'player\';S.playStarted=false;S.netRetry=0;S.trMode=false;',
    new: 'function play(i){var c=CH[i];S.cur=i;S.screen=\'player\';S.playStarted=false;S.netRetry=0;S.trMode=false;console.log(\'[play]\',c[0],c[5]);' },
  // 2. needTranscode 分支
  { old: 'if(needTranscode(c[5])){S.trMode=true;startTranscode(c[5]);',
    new: 'if(needTranscode(c[5])){console.log(\'[play] -> transcode\');S.trMode=true;startTranscode(c[5]);' },
  // 3. hls.js 分支入口
  { old: 'if(window.Hls&&Hls.isSupported()&&/\\.m3u8(\\?|$)/.test(c[5])){\n  hls=newHls();hls.loadSource(P(c[5]));hls.attachMedia(video);',
    new: 'if(window.Hls&&Hls.isSupported()&&/\\.m3u8(\\?|$)/.test(c[5])){\n  console.log(\'[play] -> hls.js\');hls=newHls();hls.loadSource(P(c[5]));hls.attachMedia(video);' },
  // 4. MANIFEST_PARSED
  { old: 'hls.on(Hls.Events.MANIFEST_PARSED,function(){ gatePlay(); });',
    new: 'hls.on(Hls.Events.MANIFEST_PARSED,function(){ console.log(\'[play] MANIFEST_PARSED\');gatePlay(); });' },
  // 5. hls ERROR 加完整 details
  { old: '    console.warn(\'[hls error]\',d.type,d.details,\'retry\',S.netRetry,\'/\',c[0]);',
    new: '    console.warn(\'[hls error]\',JSON.stringify({type:d.type,details:d.details,fatal:d.fatal,mediaError:d.mediaError,manifestLoader:d.manifestLoader,loader:d.loader,networkError:d.networkError,url:c[0]}));' },
  // 6. 原生 video 分支
  { old: '}else{video.src=P(c[5]);video.play().catch(function(){})}',
    new: '}else{console.log(\'[play] -> native video\');video.src=P(c[5]);video.play().catch(function(e){console.log(\'[play] native err\',e);})}' },
];

let changed = 0;
for (const p of patches) {
  if (t.includes(p.old)) {
    t = t.split(p.old).join(p.new);
    changed++;
  } else {
    console.log('MISS:', p.old.slice(0, 60));
  }
}

fs.writeFileSync('tv_ui.html', t);
console.log('patched:', changed, '/', patches.length);
