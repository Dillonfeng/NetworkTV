const http = require('http');
const WebSocket = require('ws');
const TARGET = process.argv[2] || 'https://m.ijntv.cn/#/pages/live/tvLive';
const SECS = parseInt(process.argv[3] || '35', 10);
function api(path) {
  return new Promise((res, rej) => {
    const req = http.request({ host: '127.0.0.1', port: 9222, path, method: 'PUT' }, r => {
      let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { res(d); } });
    });
    req.on('error', rej); req.end();
  });
}
(async () => {
  const t = await api('/json/new?' + encodeURIComponent(TARGET));
  const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 50 * 1024 * 1024 });
  let id = 0; const pend = new Map(); const hits = new Set();
  const send = (m, p) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
  ws.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); return; }
    if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (/\.(m3u8|mp4|flv|ts)(\?|$)/i.test(u) || /live|play|stream|pull|videos?/i.test(u) && u.startsWith('http')) {
        if (!hits.has(u)) { hits.add(u); console.log('[REQ] ' + u.substring(0, 260)); }
      }
    }
    if (m.method === 'Network.responseReceived') {
      const u = m.params.response.url;
      if (/\.(m3u8|flv)(\?|$)/i.test(u)) console.log('[RES ' + m.params.response.status + '] ' + u.substring(0, 240));
    }
  });
  await new Promise(r => ws.on('open', r));
  await send('Network.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: TARGET });
  await new Promise(r => setTimeout(r, SECS * 1000));
  console.log('--- 命中 ' + hits.size + ' 条 ---');
  await api('/json/close/' + t.id);
  process.exit(0);
})();