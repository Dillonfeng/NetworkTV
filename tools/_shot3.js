const http = require('http'), fs = require('fs'), WebSocket = require('ws');
const PORT = +(process.argv[3] || 9222);
function getJson(p) {
  return new Promise((r, j) => {
    http.get({ host: '127.0.0.1', port: PORT, path: p }, x => {
      let d = ''; x.on('data', c => d += c);
      x.on('end', () => { try { r(JSON.parse(d)) } catch (e) { r(null) } });
    }).on('error', j);
  });
}
(async () => {
  const out = process.argv[2] || 'shot.png';
  const l = await getJson('/json/list');
  const pages = (l || []).filter(x => x.type === 'page');
  const t = pages.find(x => /tv_ui\.html/.test(x.url || '')) || pages[0];
  if (!t) { console.error('no page target'); process.exit(2); }
  const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 80 * 1024 * 1024 });
  let id = 0; const p = new Map();
  const send = (m, q) => new Promise(r => { const i = ++id; p.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: q || {} })); });
  ws.on('message', raw => { const m = JSON.parse(raw); if (m.id && p.has(m.id)) { p.get(m.id)(m.result); p.delete(m.id) } });
  await new Promise(r => ws.on('open', r));
  const withTimeout = (pr, ms) => Promise.race([pr, new Promise(r => setTimeout(() => r(null), ms))]);
  await withTimeout(send('Page.bringToFront', {}), 3000);
  await new Promise(r => setTimeout(r, 600));
  let r = await withTimeout(send('Page.captureScreenshot', { format: 'png', fromSurface: true }), 12000);
  if (!r || !r.data) r = await withTimeout(send('Page.captureScreenshot', { format: 'png', fromSurface: false }), 12000);
  if (r && r.data) {
    fs.writeFileSync(out, Buffer.from(r.data, 'base64'));
    console.log('saved ' + out + ' ' + fs.statSync(out).size + 'B');
    process.exit(0);
  }
  console.error('capture failed/timeout');
  process.exit(3);
})();