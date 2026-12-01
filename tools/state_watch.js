const http = require('http');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJson() { return new Promise(res => http.get('http://127.0.0.1:9229/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
(async () => {
  const pages = await getJson();
  const ws = new WebSocket(pages[0].webSocketDebuggerUrl);
  let id = 0; const pending = {};
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  await new Promise(r => ws.onopen = r);
  function send(method, params) {
    return new Promise((resolve, reject) => { const i = ++id; const t = setTimeout(() => { delete pending[i]; reject(new Error('cdp timeout')); }, 25000); pending[i] = m => { clearTimeout(t); resolve(m); }; ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  }
  await send('Runtime.enable');
  const expr = `(()=>{const v=video;const bc=hls&&hls.bufferController;const t=bc&&bc.tracks||{};return JSON.stringify({screen:S.screen,cur:S.cur,started:S.playStarted,stallSince:S.stallSince,trRetry:trRetry,trOrig:trOrig?trOrig.slice(-12):null,videoWidth:v.videoWidth,readyState:v.readyState,paused:v.paused,currentTime:+v.currentTime.toFixed(2),au:t.audio?t.audio.codec:null,vcodec:t.video?t.video.codec:null})})()`;
  for (let i = 0; i < 4; i++) {
    const s = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    console.log((new Date().toISOString().slice(11, 19)), s.result.result.value);
    await sleep(2000);
  }
  ws.close();
})().catch(e => console.error(e.message));
