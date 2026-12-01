const http = require('http');
function getJson() { return new Promise(res => http.get('http://127.0.0.1:9229/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const idx = parseInt(process.argv[2] || '83', 10);
  const pages = await getJson();
  const ws = new WebSocket(pages[0].webSocketDebuggerUrl);
  let id = 0; const pending = {};
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (pending[m.id]) { pending[m.id](m); delete pending[m.id]; } };
  await new Promise(r => ws.onopen = r);
  function send(method, params) {
    return new Promise((resolve, reject) => {
      const i = ++id;
      const t = setTimeout(() => { delete pending[i]; reject(new Error('cdp timeout')); }, 15000);
      pending[i] = m => { clearTimeout(t); resolve(m); };
      ws.send(JSON.stringify({ id: i, method, params: params || {} }));
    });
  }
  await send('Runtime.enable');
  const meta = await send('Runtime.evaluate', { expression: `JSON.stringify({name:CH[${idx}][0],url:CH[${idx}][5],tr:needTranscode(CH[${idx}][5])})`, returnByValue: true });
  console.log(meta.result.result.value);
  await send('Runtime.evaluate', { expression: `play(${idx})`, returnByValue: true });
  const expr = `(()=>{const v=video,h=hls,bc=h&&h.bufferController;const t=bc&&bc.tracks||{};return JSON.stringify({w:v.videoWidth,rs:v.readyState,au:t.audio?t.audio.codec:null,vi:t.video?t.video.codec:null,src:(v.currentSrc||'').slice(0,40),ct:v.currentTime})})()`;
  for (let el = 0; el < 40000; el += 700) {
    await sleep(700);
    const s = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    const st = JSON.parse(s.result.result.value || '{}');
    console.log(el, JSON.stringify(st));
    if (st.w > 0 && st.au) break;
  }
  ws.close();
})().catch(e => console.error(e.message));
