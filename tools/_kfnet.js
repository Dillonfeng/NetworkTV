const {app, BrowserWindow} = require('electron');
const fs = require('fs');
const ALL = [];
const OUT = 'G:/Home PC/NetworkTV/tools/';
app.commandLine.appendSwitch('ignore-certificate-errors');
app.whenReady().then(() => {
  const w = new BrowserWindow({width:1400, height:900, show:true});
  const dbg = w.webContents.debugger;
  dbg.attach('1.3');
  dbg.sendCommand('Network.enable');
  dbg.on('message', async (ev, method, params) => {
    if (method !== 'Network.responseReceived') return;
    const u = params.response.url;
    ALL.push(params.response.status + ' ' + u);
    if (/\.(m3u8|flv|mp4)/i.test(u)) {
      fs.appendFileSync(OUT + '_kf_stream.txt', 'STREAM ' + params.response.status + ' ' + u + '\n');
    }
    const ct = (params.response.mimeType || '');
    if (/json/i.test(ct)) {
      try {
        const b = await dbg.sendCommand('Network.getResponseBody', {requestId: params.requestId});
        const body = b.base64Encoded ? Buffer.from(b.body, 'base64').toString('utf8') : b.body;
        if (/m3u8|flv|playUrl|liveUrl|streamUrl|rtmp/i.test(body)) {
          fs.appendFileSync(OUT + '_kf_json.txt', '\n=== ' + u + '\n' + body.slice(0, 4000) + '\n');
        }
      } catch (e) {}
    }
  });
  w.loadURL('https://admin.kftv.net.cn/broadcastCms?id=4576506160452924712&tvType=1&originType=cms');
  setTimeout(async () => {
    fs.writeFileSync(OUT + '_kf_all.txt', ALL.join('\n'));
    console.log('TOTAL ' + ALL.length);
    console.log(ALL.filter(x => /m3u8|flv|api|live|broadcast|json/i.test(x)).slice(0, 40).join('\n'));
    app.quit();
  }, 20000);
});
app.on('window-all-closed', () => app.quit());