const http = require('http'), fs = require('fs');
function getJson(port) { return new Promise(res => http.get('http://127.0.0.1:' + port + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const name = process.argv[2] || 'CCTV-1';
  const secs = parseInt(process.argv[3] || '60', 10);
  const pages = await getJson('9230');
  const t = pages.find(p => /tv_ui/i.test(p.url)) || pages[0];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = {}; const logs = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; return; }
    if (m.method === 'Runtime.consoleAPICalled') {
      const txt = (m.params.args || []).map(a => a.value !== undefined ? String(a.value) : (a.description || '')).join(' ');
      logs.push({ t: Date.now(), type: m.params.type, txt });
    }
  };
  await new Promise(r => ws.onopen = r);
  const send = (m, p) => new Promise(res => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method: m, params: p })) });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, timeout: 60000 }); return r.result && r.result.result ? r.result.result.value : null };
  await send('Runtime.enable', {});
  const idx = await ev(`CH.findIndex(c=>c[0]===${JSON.stringify(name)})`);
  if (idx == null || idx < 0) { console.log('频道不存在'); ws.close(); return; }
  await ev(`play(${idx})`);
  const samples = [];
  let lastCt = 0, freezes = 0, lastAdvance = Date.now();
  const t0 = Date.now();
  while (Date.now() - t0 < secs * 1000) {
    await sleep(1000);
    const st = await ev(`(function(){var v=video,b=-1;try{if(v.buffered&&v.buffered.length)b=v.buffered.end(v.buffered.length-1)-v.currentTime}catch(e){}return{ct:+v.currentTime.toFixed(2),buf:+b.toFixed(2),rs:v.readyState,paused:v.paused,vd:v.videoWidth,src:(srcList(CH[S.cur]&&CH[S.cur][5]||'')[S.srcIdx]||'').slice(0,70),tr:S.trMode,recov:S.recovCount}})()`);
    if (!st) continue;
    const adv = st.ct - lastCt;
    if (st.vd > 0 && !st.paused && adv > 0.4) lastAdvance = Date.now();
    if (st.vd > 0 && !st.paused && adv < 0.4 && Date.now() - lastAdvance > 3000) { freezes++; lastAdvance = Date.now(); }
    samples.push(Object.assign({ sec: Math.round((Date.now() - t0) / 1000) }, st));
    lastCt = st.ct;
  }
  const buffers = samples.map(s => s.buf).filter(x => x > 0);
  const counts = k => logs.filter(l => l.txt.includes(k)).length;
  const summary = {
    channel: name, seconds: secs,
    playedSec: +(lastCt).toFixed(1),
    firstFrameSec: (samples.find(s => s.vd > 0) || {}).sec ?? null,
    freezeEvents: freezes,
    bufMin: buffers.length ? Math.min(...buffers) : null,
    bufMax: buffers.length ? Math.max(...buffers) : null,
    srcSwitches: counts('[src]'),
    stallLadder: logs.filter(l => l.txt.includes('[stall]')).map(l => l.txt),
    netRecover: counts('[net]'),
    segFail: counts('[seg] FAIL'),
    segMissMs: logs.filter(l => /\[seg\] MISS/.test(l.txt)).map(l => parseInt((l.txt.match(/MISS (\d+)ms/) || [])[1] || 0)),
    hostLog: logs.filter(l => l.txt.includes('[host]')).map(l => l.txt),
    pipeAlert: counts('[PIPE] alert'),
    hlsErr: logs.filter(l => /\[hls error\]/.test(l.txt)).length,
    trUsed: samples.some(s => s.tr)
  };
  console.log(JSON.stringify(summary, null, 1));
  try { fs.writeFileSync('G:\\Home PC\\NetworkTV\\data\\last_watch.json', JSON.stringify({ summary, samples }, null, 1), 'utf8'); } catch (e) { }
  ws.close();
})();
