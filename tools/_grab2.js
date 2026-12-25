const http = require('http');
const WebSocket = require('ws');
const URL_T = process.argv[2];
const SECS = parseInt(process.argv[3] || '35', 10);
function getJson(path) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port: 9222, path }, r => {
      let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    }).on('error', rej);
  });
}
(async () => {
  const list = await getJson('/json/list');
  let tgt = (list || []).find(t => t.type === 'webview' && t.url === 'about:blank');
  if (!tgt) tgt = (list || []).find(t => t.type === 'webview');
  if (!tgt) { console.log('无可用 webview target'); process.exit(1); }
  console.log('# target ' + tgt.id);
  const ws = new WebSocket(tgt.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 50 * 1024 * 1024 });
  let id = 0; const pend = new Map(); const hits = new Set();
  const send = (m, p) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
  ws.on('message', raw => {
    const m = JSON.parse(raw);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); return; }
    if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (/\.(m3u8|mp4|flv)(\?|$)/i.test(u)) { if (!hits.has(u)) { hits.add(u); console.log('[REQ] ' + u.substring(0, 300)); } }
      else if (/get_?channel|liveRoom|toc|getAppCode|\.json(\?|$)/i.test(u) && !/\.(png|jpg|css|js|woff)/i.test(u)) { if (!hits.has(u)) { hits.add(u); console.log('[API] ' + u.substring(0, 300)); } }
    }
    if (m.method === 'Network.responseReceived') {
      const u = m.params.response.url;
      if (/\.(m3u8|flv)(\?|$)/i.test(u)) console.log('[RES ' + m.params.response.status + '] ' + u.substring(0, 260));
    }
  });
  await new Promise(r => ws.on('open', r));
  await send('Network.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: URL_T });
  await new Promise(r => setTimeout(r, SECS * 1000));
  console.log('--- 命中 ' + hits.size + ' ---');
  try { await send('Page.navigate', { url: 'about:blank' }); } catch (e) {}
  process.exit(0);
})();