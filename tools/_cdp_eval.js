// 通用 CDP 求值：node tools/_cdp_eval.js "<js表达式>" [端口]
const http = require('http');
const WebSocket = require('ws');
const port = process.argv[3] || '9225';
function tabs() {
  return new Promise((res, rej) => {
    http.get('http://127.0.0.1:' + port + '/json', (r) => {
      let d = '';
      r.on('data', (c) => d += c);
      r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}
(async () => {
  const list = await tabs();
  const t = list.find((x) => x.type === 'page');
  if (!t) { console.log('no page'); process.exit(1); }
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  ws.on('open', () => {
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: process.argv[2], returnByValue: true, awaitPromise: true } }));
  });
  ws.on('message', (m) => {
    const j = JSON.parse(m);
    if (j.id === 1) {
      const r = j.result || {};
      if (r.exceptionDetails) console.log('EXC ' + JSON.stringify(r.exceptionDetails, null, 1));
      else console.log(JSON.stringify(r.result ? r.result.value : r, null, 1));
      ws.close();
      process.exit(0);
    }
  });
})();
