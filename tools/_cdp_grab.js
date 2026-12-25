const http = require('http'); const fs = require('fs');
function getJSON(port, path) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port, path }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej); }); }
(async () => {
  const port = Number(process.argv[2] || 9444);
  const target = process.argv[3] || 'queryLivePageList';
  const list = await getJSON(port, '/json'); const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  const send = (m2, p) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m2, params: p })); });
  const tgt = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    if (m.method === 'Network.responseReceived' && m.params.response.url.indexOf(target) >= 0) tgt.push({ rid: m.params.requestId, url: m.params.response.url });
  };
  await new Promise(r => { ws.onopen = r; });
  await send('Network.enable'); await send('Page.enable');
  await send('Page.navigate', { url: 'about:blank' });
  await new Promise(r => setTimeout(r, 1200));
  await send('Page.navigate', { url: process.argv[4] || 'https://www.ijntv.cn/' });
  await new Promise(r => setTimeout(r, 14000));
  console.log('hit=' + tgt.length);
  for (const t of tgt) {
    console.log('URL: ' + t.url);
    const b = await send('Network.getResponseBody', { requestId: t.rid });
    const body = b.body || '';
    fs.writeFileSync('tools/_jntv_' + target + '.json', body);
    console.log('BODY len=' + body.length);
    console.log(body.slice(0, 2500));
  }
  ws.close();
})();