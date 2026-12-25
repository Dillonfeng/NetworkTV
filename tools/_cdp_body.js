const http = require('http'); const fs = require('fs');
function getJSON(port, path) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port, path }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
(async () => {
  const port = Number(process.argv[2] || 9444);
  const list = await getJSON(port, '/json'); const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  const send = (m2, p) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m2, params: p })); });
  const tgt = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    if (m.method === 'Network.responseReceived' && /tvPlusQueryPage|tvPage|QueryPage/i.test(m.params.response.url)) tgt.push({ rid: m.params.requestId, url: m.params.response.url });
  };
  await new Promise(r => { ws.onopen = r; });
  await send('Network.enable'); await send('Page.enable');
  await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await send('Page.navigate', { url: 'https://m.ijntv.cn/#/pages/live/tvLive' });
  await new Promise(r => setTimeout(r, 12000));
  for (const t of tgt) {
    console.log('URL: ' + t.url);
    const b = await send('Network.getResponseBody', { requestId: t.rid });
    const body = b.body || '';
    console.log('BODY len=' + body.length);
    fs.writeFileSync('tools/_jntv_page.json', body);
    console.log(body.slice(0, 1500));
  }
  ws.close();
})();