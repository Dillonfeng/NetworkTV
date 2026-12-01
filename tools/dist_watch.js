const http = require('http');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = process.argv[2] || '9230';
const TARGET = process.argv[3] || 'CCTV5体育';
function getJson() { return new Promise(res => http.get('http://127.0.0.1:' + PORT + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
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
  const idx = (await send('Runtime.evaluate', { expression: `CH.findIndex(x=>x[0]==='${TARGET}')`, returnByValue: true })).result.result.value;
  if (idx < 0) { console.log('NOT FOUND', TARGET); ws.close(); return; }
  await send('Runtime.evaluate', { expression: `play(${idx})`, returnByValue: true });
  console.log('playing', TARGET, 'idx=' + idx);
  const expr = `(()=>{const v=video;const bc=hls&&hls.bufferController;const t=bc&&bc.tracks||{};const err=document.querySelector('#spinner .err');return JSON.stringify({w:v.videoWidth,rs:v.readyState,paused:v.paused,ct:+v.currentTime.toFixed(2),au:t.audio?t.audio.codec:null,trRetry,recov:S.recovCount,stall:S.stallSince?Math.round((Date.now()-S.stallSince)/1000)+'s':null,err:err?err.textContent:null})})()`;
  for (let i = 0; i < 24; i++) {
    await sleep(1500);
    const s = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    console.log((i + 1) * 1.5 + 's', s.result.result.value);
  }
  ws.close();
})().catch(e => console.error(e.message));
