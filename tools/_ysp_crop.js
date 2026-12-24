// 模拟应用内裁剪：加载央视频 CCTV 页 → 注入 YSP_CSS（与 tv_ui.html 一致）→ 截图看是否铺满
// electron.exe tools/_ysp_crop.js <pid> <out.png>
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const pid = process.argv[2] || '600098637';
const outPng = process.argv[3] || path.join(__dirname, '_ysp_crop_' + pid + '.png');
app.setPath('userData', path.join(os.tmpdir(), 'ntv_ysp_prof'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

const CSS = 'html,body{margin:0!important;padding:0!important;overflow:hidden!important;background:#000!important}'
  + 'body *{visibility:hidden!important}'
  + '.video-con,.video-con *,.tv-main-con-l,.tv-main-con-l *{visibility:visible!important}'
  + '.video-con{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;z-index:2147483646!important;background:#000!important;margin:0!important;padding:0!important}'
  + '.video-con video,video{position:absolute!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;object-fit:contain!important;background:#000!important}';

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: true, width: 1280, height: 760, webPreferences: { webviewTag: false } });
  w.loadURL('https://www.yangshipin.cn/tv/home?pid=' + pid);
  await sleep(9000);
  await w.webContents.executeJavaScript(
    "(function(){var st=document.getElementById('__ntv_crop');if(!st){st=document.createElement('style');st.id='__ntv_crop';(document.head||document.documentElement).appendChild(st);}st.textContent=" + JSON.stringify(CSS) + ";var v=document.querySelector('video');if(v&&v.paused)v.play().catch(function(){});})()", true);
  await sleep(3500);
  const info = await w.webContents.executeJavaScript(
    "(function(){var v=document.querySelector('video');var r=v?v.getBoundingClientRect():null;return JSON.stringify({w:v?v.videoWidth:0,t:v?v.currentTime:0,rect:r?{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}:null,vp:[innerWidth,innerHeight]})})()", true);
  console.log('[crop]', info);
  fs.writeFileSync(outPng, (await w.webContents.capturePage()).toPNG());
  console.log('[shot]', outPng);
  app.quit();
}).catch(e => { console.log('[fatal]', e && e.stack || String(e)); app.quit(); });
