const http = require('http');
function getJson(port) { return new Promise(res => http.get('http://127.0.0.1:' + port + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const name = process.argv[2], secs = parseInt(process.argv[3] || '120', 10);
  const pages = await getJson('9230');
  const t = pages.find(p => /tv_ui/i.test(p.url)) || pages[0];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = {}; const logs = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; return; }
    if (m.method === 'Runtime.consoleAPICalled') { const txt = (m.params.args || []).map(a => a.value !== undefined ? String(a.value) : (a.description || '')).join(' '); logs.push(txt); } };
  await new Promise(r => ws.onopen = r);
  const send = (m, p) => new Promise(res => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, timeout: 60000 }); return r.result && r.result.result ? r.result.result.value : null; };
  await send('Runtime.enable', {});
  logs.length = 0;
  const idx = await ev(`CH.findIndex(c=>c[0]===${JSON.stringify(name)})`);
  await ev(`play(${idx})`);
  const rows = [];
  const t0 = Date.now();
  while (Date.now() - t0 < secs * 1000) {
    await sleep(1000);
    const st = await ev(`(function(){var v=video;var q=v.getVideoPlaybackQuality?v.getVideoPlaybackQuality():{totalVideoFrames:0};var b=-1;try{if(v.buffered&&v.buffered.length)b=v.buffered.end(v.buffered.length-1)-v.currentTime}catch(e){}return{ct:+v.currentTime.toFixed(1),buf:+b.toFixed(1),fr:q.totalVideoFrames,dr:q.droppedVideoFrames,p:v.paused,vd:v.videoWidth,rs:v.readyState,tr:S.trMode,src:(srcList(CH[S.cur][5])[S.srcIdx]||'').slice(0,45)}})()`);
    if (st) rows.push(Object.assign({ t: Math.round((Date.now() - t0) / 1000) }, st));
  }
  let frames = 0, gapSec = 0, maxGap = 0, curGap = 0, bufMin = 999, firstFrame = null;
  let prevFr = rows.length ? rows[0].fr : 0, prevCt = rows.length ? rows[0].ct : 0;
  for (const r of rows) {
    const dF = Math.max(0, r.fr - prevFr); prevFr = r.fr;
    if (r.vd > 0 && firstFrame == null) firstFrame = r.t;
    const dCt = r.ct - prevCt; prevCt = r.ct;
    frames += dF;
    if (dF > 5) { curGap = 0; } else { curGap++; gapSec += 1; if (curGap > maxGap) maxGap = curGap; }
    if (r.buf >= 0) bufMin = Math.min(bufMin, r.buf);
  }
  const s = {
    channel: name, secs, firstFrameSec: firstFrame,
    framesTotal: Math.round(frames), fpsAvg: +(frames / secs).toFixed(1),
    starveSec: gapSec, maxFreezeSec: maxGap, bufMin,
    dropped: rows.length ? rows[rows.length - 1].dr : null,
    srcSwitchLogs: logs.filter(x => x.includes('[src]')).slice(-4),
    stallLogs: logs.filter(x => x.includes('[stall]')).slice(-6),
    segFailLogs: logs.filter(x => x.includes('[seg] FAIL')).length,
    pipeAlerts: logs.filter(x => x.includes('[PIPE] alert')).length,
    hostLogs: logs.filter(x => x.includes('[host]')).slice(-4),
    hlsErr: logs.filter(x => x.includes('[hls error]')).length
  };
  console.log(JSON.stringify(s, null, 1));
  ws.close();
})();
