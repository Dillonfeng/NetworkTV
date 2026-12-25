// 独立验证央视频网页直播页：node_modules\electron\dist\electron.exe tools\_ysp_check.js <pid> [等待ms] [截图路径]
// 关键点：userData 必须可写，否则播放器解密链失效（花屏/UnknownError: Internal error.）
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

const pid = process.argv[2] || '600098637';
const waitMs = Number(process.argv[3] || 26000);
const outPng = process.argv[4] || path.join(__dirname, '_ysp_' + pid + '.png');

app.setPath('userData', path.join(os.tmpdir(), 'ntv_ysp_prof'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

const PROBE = `(function(){
  var vs=Array.prototype.slice.call(document.querySelectorAll('video'));
  var v=vs[0];
  function st(x){return x?{w:x.videoWidth,h:x.videoHeight,t:+x.currentTime.toFixed(2),rs:x.readyState,p:x.paused,err:x.error?String(x.error.code):null,src:(x.currentSrc||'').slice(0,120)}:null}
  var txt=(document.body?document.body.innerText:'').replace(/\\s+/g,' ').slice(0,400);
  return JSON.stringify({href:location.href,title:document.title,videoCount:vs.length,v:st(v),text:txt});
})()`;

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: true, width: 1280, height: 760, webPreferences: { webviewTag: false } });
  const url = 'https://www.yangshipin.cn/tv/home?pid=' + pid;
  console.log('[open]', url);
  try { w.loadURL(url); } catch (e) { console.log('[load err]', String(e)); }
  let last = null;
  for (let i = 0; i < waitMs / 2000; i++) {
    await sleep(2000);
    try {
      const s = await w.webContents.executeJavaScript(PROBE, true);
      last = JSON.parse(s);
      console.log('[' + (i + 1) * 2 + 's]', JSON.stringify(last.v), 'vc=' + last.videoCount);
    } catch (e) { console.log('[' + (i + 1) * 2 + 's] probe fail', String(e).slice(0, 160)); }
  }
  try {
    const img = await w.webContents.capturePage();
    fs.writeFileSync(outPng, img.toPNG());
    console.log('[shot]', outPng);
  } catch (e) { console.log('[shot err]', String(e)); }
  console.log('[final]', JSON.stringify(last));
  app.quit();
}).catch(e => { console.log('[fatal]', e && e.stack || String(e)); app.quit(); });
