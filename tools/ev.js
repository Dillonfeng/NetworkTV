const http = require('http');
function getJson(port) { return new Promise(res => http.get('http://127.0.0.1:' + port + '/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
(async () => {
  const port = process.env.P || '9230';
  const pages = await getJson(port);
  const t = pages.find(p => /tv_ui/i.test(p.url)) || pages[0];
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pend = {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
  await new Promise(r => ws.onopen = r);
  const send = (m, p) => new Promise(res => { const i = ++id; pend[i] = res; ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  const r = await send('Runtime.evaluate', { expression: process.argv[2], returnByValue: true, awaitPromise: true, timeout: 60000 });
  if (r.result && r.result.exceptionDetails) console.log('EXC', JSON.stringify(r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || r.result.exceptionDetails.text));
  else console.log(JSON.stringify(r.result && r.result.result && r.result.result.value, null, 1));
  ws.close();
})();
