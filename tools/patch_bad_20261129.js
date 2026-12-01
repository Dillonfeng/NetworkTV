const fs=require('fs');
const P='G:\\Home PC\\NetworkTV\\tv_ui.html';
let h=fs.readFileSync(P,'utf8'); const crlf=h.includes('\r\n'); let n=h.replace(/\r\n/g,'\n');
function rep(a,b,tag){ if(n.indexOf(a)<0){ console.log('MISS '+tag); return; } n=n.replace(a,b); console.log('OK '+tag); }
// 1) 黑名单函数
rep('function chooseSrc(c){',
`function markBadSrc(u){try{if(!u)return;var b=JSON.parse(localStorage.getItem('ntv_bad')||'[]');if(b.indexOf(u)<0){b.push(u);if(b.length>300)b=b.slice(-300);localStorage.setItem('ntv_bad',JSON.stringify(b));}}catch(e){}}
function isBadSrc(u){try{var b=JSON.parse(localStorage.getItem('ntv_bad')||'[]');return b.indexOf(u)>=0;}catch(e){return false}}
function chooseSrc(c){`,'badFn');
// 2) 选源跳过黑名单
rep(`      for(var k=0;k<rs.length;k++){ var t=tier(rs[k]); if(t<bestT){bestT=t;bestI=k;} else if(t===bestT&&bestI>=0&&effK(rs[k],k)>effK(rs[bestI],bestI)){bestI=k;} }`,
`      for(var k=0;k<rs.length;k++){ var t=tier(rs[k]); if(isBadSrc(urls[k]))t=9; if(t<bestT){bestT=t;bestI=k;} else if(t===bestT&&bestI>=0&&effK(rs[k],k)>effK(rs[bestI],bestI)){bestI=k;} }`,'skipBad');
// 3) hls.js 起播黑屏也记黑名单
rep(`      if(video.videoWidth>0&&bb>0.5)return;
      console.log('[slow] 起播26s无画面无缓冲 → 换源');`,
`      if(video.videoWidth>0&&bb>0.5)return;
      markBadSrc(src);
      console.log('[slow] 起播26s无画面无缓冲 → 换源');`,'badHls');
// 4) 转码通道起播 30s 无画面 → 记黑名单并换源
rep(`hls.on(Hls.Events.MANIFEST_PARSED,function(){video.play().catch(function(){video.play().catch(function(){})})});`,
`hls.on(Hls.Events.MANIFEST_PARSED,function(){video.play().catch(function(){video.play().catch(function(){})});
    var _h=hls;setTimeout(function(){ if(!_h||hls!==_h)return; if(video.videoWidth>0)return;
      markBadSrc(trOrig); console.log('[slow] 转码30s仍无画面 → 换源'); if(tryNextSrc('trblack'))return; },30000);
  });`,'badTr');
fs.writeFileSync(P, crlf?n.replace(/\n/g,'\r\n'):n,'utf8');