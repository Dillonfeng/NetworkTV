const {app, BrowserWindow} = require('electron');
const fs = require('fs');
const LOGS = [];
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
app.commandLine.appendSwitch('ignore-certificate-errors');
app.whenReady().then(() => {
  const w = new BrowserWindow({width:420, height:860, show:true, webPreferences:{webSecurity:false}});
  const ses = w.webContents.session;
  w.webContents.setUserAgent(IOS_UA);
  ses.setUserAgent(IOS_UA);
  ses.webRequest.onHeadersReceived({urls:['*://*.ijntv.cn/*']}, (d, cb) => {
    const h = Object.assign({}, d.responseHeaders);
    h['Access-Control-Allow-Origin'] = ['*'];
    LOGS.push('HDR ' + (d.statusCode||'') + ' ' + d.url.slice(0,100));
    cb({responseHeaders:h});
  });
  ses.webRequest.onBeforeSendHeaders({urls:['*://*.ijntv.cn/*']}, (d, cb) => {
    const h = Object.assign({}, d.requestHeaders);
    delete h['Origin'];
    delete h['Referer'];
    h['User-Agent'] = IOS_UA;
    h['Accept'] = '*/*';
    h['Accept-Language'] = 'zh-CN,zh;q=0.9';
    h['sec-fetch-dest'] = 'empty';
    h['sec-fetch-mode'] = 'cors';
    h['sec-fetch-site'] = 'same-site';
    cb({requestHeaders:h});
  });
  w.loadURL('https://m.ijntv.cn/#/pages/live/tvLive');
  setTimeout(async () => {
    let r='';
    try {
      r = await w.webContents.executeJavaScript(`(function(){
        var v=document.querySelectorAll('video');var out=[];
        for(var i=0;i<v.length;i++){var e=v[i];out.push({rs:e.readyState,ct:Math.round(e.currentTime*10)/10,paused:e.paused,err:e.error?e.error.code:0});}
        return JSON.stringify({count:v.length,video:out,body:document.body.innerText.slice(0,100)});
      })()`);
    } catch(e){ r='ERR '+e.message; }
    console.log('RESULT ' + r);
    console.log('HDRLOG ' + JSON.stringify(LOGS.filter(x=>/quehuam/.test(x)),null,1));
    try { const img = await w.webContents.capturePage(); fs.writeFileSync('G:/Home PC/NetworkTV/tools/_h5_jn_ios.png', img.toPNG()); } catch(e){}
    app.quit();
  }, 17000);
});
app.on('window-all-closed', () => app.quit());