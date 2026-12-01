const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = process.argv[2] || '9229';
const TARGET = process.argv[3] || 'CCTV2财经';
function getJson() { return new Promise(res => http.get('http://127.0.0.1:' + PORT + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
function trSegs() {
  const root = path.join(os.tmpdir(), 'networktv-tr');
  if (!fs.existsSync(root)) return { dirs: 0, segs: 0 };
  const dirs = fs.readdirSync(root).filter(d => fs.statSync(path.join(root, d)).isDirectory());
  let segs = 0;
  for (const d of dirs) {
    try { segs += fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.ts')).length; } catch (e) {}
  }
  return { dirs: dirs.length, segs };
}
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
  // 注入错误计数
  await send('Runtime.evaluate', { expression: 'window.__errs=[];if(hls){hls.off&&hls.off(Hls.Events.ERROR);hls.on(Hls.Events.ERROR,function(e,d){if(d&&d.fatal)window.__errs.push(d.type+"/"+d.details)})}' });
  const idx = (await send('Runtime.evaluate', { expression: `CH.findIndex(x=>x[0]==='${TARGET}')`, returnByValue: true })).result.result.value;
  await send('Runtime.evaluate', { expression: `play(${idx})`, returnByValue: true });
  console.log('playing', TARGET, 'idx=' + idx);
  const expr = `(()=>{const v=video;let buf=-1;try{if(v.buffered&&v.buffered.length)buf=+(v.buffered.end(v.buffered.length-1)-v.currentTime).toFixed(2)}catch(e){}const bc=hls&&hls.bufferController;const t=bc&&bc.tracks||{};return JSON.stringify({ct:+v.currentTime.toFixed(2),rs:v.readyState,paused:v.paused,w:v.videoWidth,buf,au:t.audio?'y':'n',errs:window.__errs.length})})()`;
  let lastCt = -1, stalls = 0;
  for (let i = 0; i < 40; i++) {
    await sleep(1500);
    const s = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    const st = JSON.parse(s.result.result.value || '{}');
    if (lastCt >= 0 && st.ct === lastCt && st.rs >= 1) stalls++;
    lastCt = st.ct;
    const tr = trSegs();
    console.log(`${(i + 1) * 1.5}s ct=${st.ct} buf=${st.buf} rs=${st.rs} paused=${st.paused} w=${st.w} au=${st.au} segs=${tr.segs} dirs=${tr.dirs} errs=${st.errs} stallTicks=${stalls}`);
  }
  ws.close();
})().catch(e => console.error(e.message));
