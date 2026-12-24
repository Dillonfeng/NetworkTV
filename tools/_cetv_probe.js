// 探测 CETV 官方直播页真实取流请求：electron.exe tools/_cetv_probe.js <url> [秒]
const { app, BrowserWindow, session } = require('electron');
const os = require('os');
const path = require('path');
console.log('[boot] cetv probe');

const url = process.argv[2] || 'https://www.centv.cn/cetv1/index.html';
const secs = Number(process.argv[3] || 30);
app.setPath('userData', path.join(os.tmpdir(), 'ntv_cetv_prof'));
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const seen = [];
function norm(u) { return u.length > 220 ? u.slice(0, 220) : u; }

app.whenReady().then(async () => {
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => {
    const u = d.url;
    if (/m3u8|\.flv|video\/player\/|live|stream|\.ts\b/i.test(u) && !/\.(css|js|png|jpg|gif|woff2?)(\?|$)/i.test(u)) {
      if (seen.indexOf(norm(u)) < 0 && seen.length < 120) seen.push(norm(u));
    }
    cb({});
  });
  const w = new BrowserWindow({ show: true, width: 1280, height: 800, webPreferences: {} });
  w.webContents.on('console-message', (e, lvl, msg) => {
    if (/error|fail|m3u8|stream/i.test(msg)) console.log('[console]', msg.slice(0, 200));
  });
  w.loadURL(url);
  await new Promise(r => setTimeout(r, secs * 1000));
  let frames = 0;
  try { frames = w.webContents.mainFrame.frames.length; } catch (e) {}
  console.log('[frames]', frames);
  for (let i = 0; i < frames; i++) {
    try {
      const f = w.webContents.mainFrame.frames[i];
      const s = await f.executeJavaScript('(function(){var v=document.querySelector("video");return JSON.stringify({u:location.href.slice(0,80),w:v?v.videoWidth:0,t:v?v.currentTime:-1,src:v?(v.currentSrc||v.src||"").slice(0,140):""})})()', true);
      console.log('[frame' + i + ']', s);
    } catch (e) { console.log('[frame' + i + '] err', String(e).slice(0, 100)); }
  }
  console.log('--- requests ---');
  seen.forEach(u => console.log(u));
  app.quit();
}).catch(e => { console.log('[fatal]', String(e)); app.quit(); });
