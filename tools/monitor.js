// 用法: node tools/monitor.js <频道名> <总秒数> <采样间隔秒>
const http = require('http');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJson(port) {
  return new Promise(res => http.get('http://127.0.0.1:' + port + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); }));
}
(async () => {
  const name = process.argv[2];
  const total = parseInt(process.argv[3] || '180', 10);
  const step = parseInt(process.argv[4] || '5', 10);
  const pages = await getJson('9230');
  const t = pages.find(p => /tv_ui/i.test(p.url)) || pages[0];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise(r => ws.onopen = r);
  const send = (m, p) => new Promise(res => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true, timeout: 60000 }); return r.result && r.result.result ? r.result.result.value : null; };
  const idx = await ev(`CH.findIndex(c=>c[0]===${JSON.stringify(name)})`);
  if (idx < 0) { console.log('频道未找到: ' + name); ws.close(); return; }
  await ev(`play(${idx})`);
  const t0 = Date.now();
  let lastFr = null, lastCt = null, lastAt = null;
  while ((Date.now() - t0) / 1000 < total) {
    await sleep(step * 1000);
    const s = await ev(`(function(){var v=video;var q=v.getVideoPlaybackQuality();var b=-1;try{if(v.buffered.length)b=v.buffered.end(v.buffered.length-1)-v.currentTime}catch(e){}return {ct:+v.currentTime.toFixed(2),fr:q.totalVideoFrames,drop:q.droppedVideoFrames,buf:+b.toFixed(1),rs:v.readyState,tr:!!S.trMode}})()`);
    if (!s) { console.log('采样失败'); continue; }
    const now = Date.now();
    let fps = null, wall = null;
    if (lastCt !== null) {
      const dFr = s.fr - lastFr;
      wall = (now - lastAt) / 1000;
      fps = +(dFr / wall).toFixed(2);
    }
    lastFr = s.fr; lastCt = s.ct; lastAt = now;
    console.log('t=' + Math.round((now - t0) / 1000) + 's ct=' + s.ct + ' buf=' + s.buf + ' rs=' + s.rs + ' fps=' + fps + ' 丢帧=' + s.drop + ' 转码=' + s.tr);
  }
  ws.close();
})();