// CDP 抓包：打开页面，收集媒体请求与视频状态
const http = require('http');
function getJSON(port, path) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port, path }, r => {
      let d = ''; r.on('data', c => d += c);
      r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } });
    }).on('error', rej);
  });
}
(async () => {
  const url = process.argv[2];
  const sec = Number(process.argv[3] || 25);
  const port = Number(process.argv[4] || 9444);
  const list = await getJSON(port, '/json');
  const page = list.find(t => t.type === 'page');
  if (!page) { console.log('no page target'); return; }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  const send = (method, params) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const urls = new Set();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (/m3u8|\.mp4|\.flv|\/live|playlist/i.test(u)) urls.add(u);
    }
  };
  await new Promise(r => { ws.onopen = r; });
  await send('Network.enable');
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url });
  await new Promise(r => setTimeout(r, sec * 1000));
  const st = await send('Runtime.evaluate', {
    expression: `(()=>{const v=document.querySelectorAll('video');let o=[];v.forEach(x=>o.push({src:(x.currentSrc||'').slice(0,160),rs:x.readyState,err:x.error&&x.error.code}));return JSON.stringify({n:v.length,v:o,text:(document.body.innerText||'').slice(0,600)})})()`,
    returnByValue: true
  });
  console.log('--- media urls ---');
  for (const u of urls) console.log(u);
  console.log('--- page state ---');
  console.log(st.result && st.result.value);
  ws.close();
})();