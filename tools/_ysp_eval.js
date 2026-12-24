// 通用：加载央视频页 → 等待 → 执行指定 JS 文件 → 打印结果
// electron.exe tools/_ysp_eval.js <pid> <jsfile> [等待ms]
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const pid = process.argv[2] || '600098637';
const jsFile = process.argv[3];
const waitMs = Number(process.argv[4] || 8000);
app.setPath('userData', path.join(os.tmpdir(), 'ntv_ysp_prof'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: true, width: 1280, height: 760, webPreferences: { webviewTag: false } });
  w.loadURL('https://www.yangshipin.cn/tv/home?pid=' + pid);
  await sleep(waitMs);
  const code = jsFile ? fs.readFileSync(jsFile, 'utf8') : '1+1';
  try {
    const r = await w.webContents.executeJavaScript(code, true);
    console.log('=== RESULT ===');
    console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
  } catch (e) { console.log('[eval err]', String(e).slice(0, 400)); }
  app.quit();
}).catch(e => { console.log('[fatal]', e && e.stack || String(e)); app.quit(); });
