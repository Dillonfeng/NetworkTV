const WebSocket = require('ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  const p = list.find((t) => t.type === 'page' && /tv_ui/.test(t.url)) || list.find((t) => t.type === 'page');
  const ws = new WebSocket(p.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise((r) => ws.on('open', r));
  const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r.result && r.result.result ? r.result.result.value : 'ERR'; };
  console.log('channel', await ev('CH[S.cur][0]'), 'vis', await ev('document.visibilityState'));
  for (let i = 0; i < 20; i++) {
    const s = await ev("(function(){var q=video.getVideoPlaybackQuality?video.getVideoPlaybackQuality():null;return [video.currentTime.toFixed(2),(q?q.totalVideoFrames:-1),video.videoWidth,document.visibilityState].join('|')})()");
    console.log(i, s);
    await sleep(1000);
  }
  ws.close();
})().catch((e) => console.log('FAIL', e.message));
