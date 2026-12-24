(function(){
  var v=document.querySelector('video');
  var ifr=Array.from(document.querySelectorAll('iframe')).map(function(f){return f.src.slice(0,110)});
  var all=performance.getEntriesByType('resource').map(function(e){return e.name});
  return JSON.stringify({
    mainV: v?{w:v.videoWidth,h:v.videoHeight,cur:(v.currentSrc||'').slice(0,110),ready:v.readyState}:null,
    iframeCount: ifr.length,
    iframes: ifr,
    cntvHlsCount: all.filter(function(n){return /cntv-hls/.test(n)}).length,
    rawM3u8: all.filter(function(n){return /\.m3u8/.test(n)&&!/play\.1\./.test(n)}).map(function(n){return n.slice(0,130)}),
    tsSample: all.filter(function(n){return /\.ts/.test(n)}).slice(0,3).map(function(n){return n.slice(0,130)})
  });
})()
