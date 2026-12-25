const fs = require('fs');
const path = require('path');
const LOG = path.join(__dirname, '_probe4.log');
function log(s) { try { fs.appendFileSync(LOG, s + '\n'); } catch (e) {} }
try { fs.writeFileSync(LOG, ''); } catch (e) {}

const { app, BrowserWindow, session } = require('electron');
log('[boot4] electron ' + process.versions.electron);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const urls = [];
app.on('render-process-gone', (e, wc, d) => log('[render gone] ' + JSON.stringify(d)));
app.on('child-process-gone', (e, d) => log('[child gone] ' + JSON.stringify(d).slice(0, 200)));
app.whenReady().then(async () => {
  log('[ready]');
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => {
    if (/m3u8|\.flv|video\/player|getcontrol/i.test(d.url) && !/\.(js|css|png|jpg)(\?|$)/i.test(d.url)) {
      if (urls.length < 100) urls.push(d.url);
    }
    cb({});
  });
  const w = new BrowserWindow({ show: true, width: 1200, height: 800 });
  w.webContents.on('did-fail-load', (e, code, desc, u) => log('[fail load] ' + code + ' ' + desc + ' ' + String(u).slice(0, 80)));
  w.loadURL(process.argv[2]);
  await new Promise(r => setTimeout(r, Number(process.argv[3] || 25) * 1000));
  log('[urls] ' + urls.length);
  urls.forEach(u => log('  ' + u.slice(0, 240)));
  try {
    const n = w.webContents.mainFrame.frames.length;
    log('[frames] ' + n);
    for (let i = 0; i < n; i++) {
      const s = await w.webContents.mainFrame.frames[i].executeJavaScript('(function(){var v=document.querySelector("video");return JSON.stringify({u:location.href.slice(0,70),w:v?v.videoWidth:0,t:v?+v.currentTime.toFixed(1):-1,src:v?(v.currentSrc||"").slice(0,150):""})})()', true);
      log('[f' + i + '] ' + s);
    }
  } catch (e) { log('[frames err] ' + String(e).slice(0, 120)); }
  try { fs.writeFileSync(path.join(__dirname, '_probe4.png'), (await w.webContents.capturePage()).toPNG()); } catch (e) {}
  log('[done]');
  app.quit();
}).catch(e => { log('[fatal] ' + String(e && e.stack || e)); app.quit(); });
