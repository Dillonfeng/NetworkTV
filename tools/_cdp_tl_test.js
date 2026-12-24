// 故障注入：把卡顿基线 S.lastPos 人为推到 ct 之后 900 秒，模拟「转码会话重建后 ct 归零」
const WebSocket = require('ws');
const PORT = +(process.argv[2] || 9222);
const NAME = process.argv[3] || '河南延津综合';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function findPage() {
  for (let i = 0; i < 20; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
      const p = list.find((t) => t.type === 'page' && /tv_ui/.test(t.url)) || list.find((t) => t.type === 'page');
      if (p) return p;
    } catch (e) {}
    await sleep(500);
  }
  throw new Error('CDP 页面未找到');
}
(async () => {
  const page = await findPage();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  await new Promise((r) => ws.on('open', r));
  const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) return 'EXC ' + JSON.stringify(r.result.exceptionDetails.text);
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  const idx = await ev("CH.findIndex(function(c){return c[0]==='" + NAME + "'})");
  console.log('频道索引', idx);
  await ev('play(' + idx + ')');
  await sleep(15000);
  const st = "JSON.stringify({ct:+video.currentTime.toFixed(1),lastPos:+S.lastPos.toFixed(1),buf:+((video.buffered.length?video.buffered.end(video.buffered.length-1)-video.currentTime:-1)).toFixed(1),tr:S.trMode,paused:video.paused})";
  console.log('注入前 ', await ev(st));
  await ev('S.lastPos=video.currentTime+900;S.lastPosAt=Date.now()-900000;"injected"');
  await sleep(3000);
  console.log('注入 +3s', await ev(st), 'stallSince=', await ev('S.stallSince'));
  await sleep(4000);
  console.log('注入 +7s', await ev(st));
  ws.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
