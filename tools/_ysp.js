const {app, BrowserWindow} = require('electron');
const fs = require('fs');
const API = [];
app.commandLine.appendSwitch('ignore-certificate-errors');
app.whenReady().then(() => {
  const w = new BrowserWindow({width:1400, height:900, show:true});
  const dbg = w.webContents.debugger;
  dbg.attach('1.3');
  dbg.sendCommand('Network.enable');
  dbg.on('message', async (ev, method, params) => {
    if (method !== 'Network.responseReceived') return;
    const u = params.response.url;
    const ct = (params.response.mimeType||'') + '|' + (params.response.headers['content-type']||'');
    if (!/json/.test(ct)) return;
    API.push(u);
    if (API.length > 200) return;
    try {
      const b = await dbg.sendCommand('Network.getResponseBody', {requestId: params.requestId});
      const body = b.base64Encoded ? Buffer.from(b.body,'base64').toString('utf8') : b.body;
      if (/济南/.test(body)) {
        fs.appendFileSync('G:/Home PC/NetworkTV/tools/_ysp_hits.txt', '\n=== ' + u + '\n' + body.slice(0, 3000) + '\n');
      }
    } catch (e) {}
  });
  w.loadURL('https://www.yangshipin.cn/tv');
  setTimeout(async () => {
    fs.writeFileSync('G:/Home PC/NetworkTV/tools/_ysp_api.txt', API.join('\n'));
    console.log('API_COUNT ' + API.length);
    console.log(API.filter(x=>/api/i.test(x)).slice(0,25).join('\n'));
    app.quit();
  }, 22000);
});
app.on('window-all-closed', () => app.quit());