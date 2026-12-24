const {app, BrowserWindow} = require('electron');
const fs = require('fs');
const LOGS = [];
app.commandLine.appendSwitch('ignore-certificate-errors');
app.whenReady().then(() => {
  const w = new BrowserWindow({width:1280, height:760, show:true, title:'H5 test'});
  const ses = w.webContents.session;
  ses.webRequest.onErrorOccurred({urls:['*://*/*']}, (d) => {
    if (/\.(m3u8|ts|m4s|flv|mp4)/i.test(d.url) || /ijntv|quehuam|dspull/.test(d.url)) {
      LOGS.push('ERR ' + d.error + ' ' + d.url.slice(0,150));
    }
  });
  ses.webRequest.onCompleted({urls:['*://*/*']}, (d) => {
    if (/\.(m3u8|ts|flv)/i.test(d.url)) {
      LOGS.push(d.statusCode + ' ' + d.url.slice(0,150));
    }
  });
  w.loadURL('https://m.ijntv.cn/#/pages/live/tvLive');
  setTimeout(async () => {
    let r = '';
    try {
      r = await w.webContents.executeJavaScript(`(function(){
        var v=document.querySelectorAll('video');var out=[];
        for(var i=0;i<v.length;i++){
          var e=v[i];
          out.push({i:i,rs:e.readyState,ct:Math.round(e.currentTime*10)/10,dur:isFinite(e.duration)?Math.round(e.duration):-1,
            paused:e.paused,net:e.networkState,err:e.error?e.error.code:0,src:(e.currentSrc||e.src||'').slice(0,140)});
        }
        return JSON.stringify({count:v.length,video:out,url:location.href,body:document.body.innerText.slice(0,160)});
      })()`);
    } catch (e) { r = 'EXEC_ERR ' + e.message; }
    console.log('RESULT ' + r);
    console.log('NETLOG ' + JSON.stringify(LOGS.slice(0,25), null, 1));
    try { const img = await w.webContents.capturePage(); fs.writeFileSync('G:/Home PC/NetworkTV/tools/_h5_jn.png', img.toPNG()); } catch (e) {}
    app.quit();
  }, 16000);
});
app.on('window-all-closed', () => app.quit());