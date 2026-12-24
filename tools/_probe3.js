const { app, BrowserWindow, session } = require('electron');
console.log('[boot2]');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const urls = [];
app.whenReady().then(async () => {
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => {
    if (/m3u8|\.flv|video\/player|getcontrol|\.ts(\?|$)/i.test(d.url) && !/\.(js|css|png|jpg)(\?|$)/i.test(d.url)) {
      if (urls.length < 100) urls.push(d.url);
    }
    cb({});
  });
  const w = new BrowserWindow({ show: true, width: 1200, height: 800 });
  w.loadURL(process.argv[2]);
  await new Promise(r => setTimeout(r, Number(process.argv[3] || 25) * 1000));
  console.log('[urls]', urls.length);
  urls.forEach(u => console.log(u.slice(0, 240)));
  try {
    const n = w.webContents.mainFrame.frames.length;
    console.log('[frames]', n);
    for (let i = 0; i < n; i++) {
      const s = await w.webContents.mainFrame.frames[i].executeJavaScript('(function(){var v=document.querySelector("video");return JSON.stringify({u:location.href.slice(0,70),w:v?v.videoWidth:0,t:v?+v.currentTime.toFixed(1):-1,src:v?(v.currentSrc||"").slice(0,150):""})})()', true);
      console.log('[f' + i + ']', s);
    }
  } catch (e) { console.log('[frames err]', String(e).slice(0, 120)); }
  app.quit();
}).catch(e => { console.log('[fatal]', String(e)); app.quit(); });
