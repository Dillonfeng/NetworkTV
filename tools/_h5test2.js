const {app, BrowserWindow} = require('electron');
const fs = require('fs');
const LOGS = [];
app.commandLine.appendSwitch('ignore-certificate-errors');
app.commandLine.appendSwitch('disable-features','OutOfBlinkCors');
const CORS_TARGETS = ['*://quehuamvc.ijntv.cn/*','*://*.ijntv.cn/*','*://dspull.ijntv.cn/*'];
app.whenReady().then(() => {
  const w = new BrowserWindow({width:1280, height:760, show:true, webPreferences:{webSecurity:false}});
  const ses = w.webContents.session;
  // 1) 给上游响应补 CORS 头
  ses.webRequest.onHeadersReceived({urls:CORS_TARGETS}, (d, cb) => {
    const h = Object.assign({}, d.responseHeaders);
    h['Access-Control-Allow-Origin'] = ['*'];
    h['Access-Control-Allow-Headers'] = ['*'];
    h['Access-Control-Allow-Methods'] = ['GET,POST,OPTIONS'];
    h['Access-Control-Expose-Headers'] = ['*'];
    LOGS.push('HDR ' + (d.statusCode||'') + ' ' + d.url.slice(0,110));
    cb({responseHeaders:h});
  });
  // 2) 注入 Origin / Referer，骗过 WAF
  ses.webRequest.onBeforeSendHeaders({urls:CORS_TARGETS}, (d, cb) => {
    const h = Object.assign({}, d.requestHeaders);
    h['Origin'] = 'https://m.ijntv.cn';
    h['Referer'] = 'https://m.ijntv.cn/';
    cb({requestHeaders:h});
  });
  ses.webRequest.onErrorOccurred({urls:['*://*/*']}, (d) => {
    if (/\.(m3u8|ts|m4s)/i.test(d.url)) LOGS.push('ERR ' + d.error + ' ' + d.url.slice(0,130));
  });
  ses.webRequest.onCompleted({urls:['*://*/*']}, (d) => {
    if (/\.(m3u8|ts|m4s)/i.test(d.url)) LOGS.push('OK ' + d.statusCode + ' ' + d.url.slice(0,130));
  });
  w.loadURL('https://m.ijntv.cn/#/pages/live/tvLive');
  setTimeout(async () => {
    let r='';
    try {
      r = await w.webContents.executeJavaScript(`(function(){
        var v=document.querySelectorAll('video');var out=[];
        for(var i=0;i<v.length;i++){var e=v[i];
          out.push({rs:e.readyState,ct:Math.round(e.currentTime*10)/10,dur:isFinite(e.duration)?Math.round(e.duration):-1,
          paused:e.paused,net:e.networkState,err:e.error?e.error.code:0});
        }
        return JSON.stringify({count:v.length,video:out,body:document.body.innerText.slice(0,120)});
      })()`);
    } catch(e){ r='EXEC_ERR '+e.message; }
    console.log('RESULT ' + r);
    console.log('NETLOG ' + JSON.stringify(LOGS.slice(0,30),null,1));
    try { const img = await w.webContents.capturePage(); fs.writeFileSync('G:/Home PC/NetworkTV/tools/_h5_jn_cors.png', img.toPNG()); } catch(e){}
    app.quit();
  }, 18000);
});
app.on('window-all-closed', () => app.quit());