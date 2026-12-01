// 用法: node tools/shot.js <频道名> [等待秒] [截图名]
const http = require('http'), fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJson(port) {
  return new Promise(res => http.get('http://127.0.0.1:' + port + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); }));
}
(async () => {
  const name = process.argv[2], wait = parseInt(process.argv[3] || '12', 10), tag = process.argv[4] || name;
  const pages = await getJson('9230');
  const t = pages.find(p => /tv_ui/i.test(p.url)) || pages[0];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise(r => ws.onopen = r);
  const send = (m, p) => new Promise(res => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true, timeout: 60000 }); return r.result && r.result.result ? r.result.result.value : null; };
  try { await send('Page.bringToFront', {}); } catch (e) {}
  try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) {}
  const idx = await ev(`CH.findIndex(c=>c[0]===${JSON.stringify(name)})`);
  await ev(`play(${idx})`);
  await sleep(wait * 1000);
  const st = await ev(`(function(){var v=video;var q=v.getVideoPlaybackQuality();var r=v.getBoundingClientRect();var s=getComputedStyle(v);return {vw:v.videoWidth,vh:v.videoHeight,fit:s.objectFit,w:Math.round(r.width),h:Math.round(r.height),ct:+v.currentTime.toFixed(1),fr:q.totalVideoFrames,drop:q.droppedVideoFrames,src:(srcList(CH[S.cur][5])[S.srcIdx]||'').slice(0,60),label:CH[S.cur][3]}})()`);
  const f0 = st ? st.fr : 0;
  await sleep(8000);
  const st2 = await ev(`(function(){var v=video;var q=v.getVideoPlaybackQuality();var b=-1;try{if(v.buffered.length)b=v.buffered.end(v.buffered.length-1)-v.currentTime}catch(e){}return {ct:+v.currentTime.toFixed(1),fr:q.totalVideoFrames,buf:+b.toFixed(1)}})()`);
  console.log(JSON.stringify(Object.assign({}, st, { fps8s: st2 ? +(st2.fr - f0) / 8 : null, ct8s: st2 && st2.ct, buf: st2 && st2.buf }), null, 1));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (shot.result && shot.result.data) {
    const dir = 'G:\\Home PC\\NetworkTV\\data\\shots';
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    fs.writeFileSync(dir + '\\' + tag + '.png', Buffer.from(shot.result.data, 'base64'));
    console.log('shot: ' + dir + '\\' + tag + '.png');
  }
  ws.close();
})();
