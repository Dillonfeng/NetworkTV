const http = require('http');
const WebSocket = require('ws');
const port = '9222';
const chan = process.argv[2] || '河南乡村';
function tabs() { return new Promise((res, rej) => { http.get('http://127.0.0.1:' + port + '/json', (r) => { let d = ''; r.on('data', (c) => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); }); }
(async () => {
  const list = await tabs();
  const t = list.find((x) => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 1;
  const send = (method, params) => ws.send(JSON.stringify({ id: id++, method, params }));
  ws.on('open', () => {
    send('Runtime.enable');
    send('Log.enable');
    setTimeout(() => send('Runtime.evaluate', { expression: "(()=>{const i=CH.findIndex(c=>c[0]==='" + chan + "');play(i);return i;})()", returnByValue: true }), 300);
    setTimeout(() => {
      send('Runtime.evaluate', { expression: "(()=>{const v=document.querySelector('video');return JSON.stringify({srcIdx:S.srcIdx,trMode:S.trMode,playStarted:S.playStarted,allDead:S._allDead,rs:v.readyState,ns:v.networkState,vsrc:v.currentSrc.slice(0,80),err:v.error&&v.error.message,stallEvt:(S.stallEvt||[]).slice(-3)})})()", returnByValue: true });
    }, 14000);
  });
  ws.on('message', (m) => {
    const j = JSON.parse(m);
    if (j.method === 'Runtime.consoleAPICalled') {
      const a = j.params.args.map((x) => x.value !== undefined ? x.value : (x.description || '')).join(' ');
      if (/play|hntv|slow|tr|src|error|黑|转/.test(a)) console.log('[console]', a.slice(0, 200));
    } else if (j.method === 'Log.entryAdded') {
      console.log('[log]', j.params.entry.level, (j.params.entry.text || '').slice(0, 200));
    } else if (j.result && j.result.result && j.result.result.value !== undefined) {
      console.log('[eval]', j.result.result.value);
      if (String(j.result.result.value).startsWith('{')) { ws.close(); process.exit(0); }
    }
  });
  setTimeout(() => process.exit(0), 20000);
})();
