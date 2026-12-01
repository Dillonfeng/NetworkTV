const http = require('http');
const sleep = ms => new Promise(r => setTimeout(r, ms));
function getJson() { return new Promise(res => http.get('http://127.0.0.1:9229/json', r => { let c = ''; r.on('data', d => c += d); r.on('end', () => res(JSON.parse(c))); })); }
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
  const names = ['CCTV1综合', 'CCTV2财经', 'CCTV4中文国际', 'CCTV5体育', 'CCTV6电影'];
  for (const n of names) {
    const idx = (await send('Runtime.evaluate', { expression: `CH.findIndex(x=>x[0]==='${n}')`, returnByValue: true })).result.result.value;
    const info = (await send('Runtime.evaluate', { expression: `JSON.stringify({idx:${idx}, tr:needTranscode(CH[${idx}][5]), url:CH[${idx}][5]})`, returnByValue: true })).result.result.value;
    console.log(n, '->', info);
  }
  ws.close();
})().catch(e => console.error(e.message));
