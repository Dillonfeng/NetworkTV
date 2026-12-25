const http = require('http'), fs = require('fs'), WebSocket = require('ws');
const PORT = 9222;
const NAME = process.argv[2];
const OUT = process.argv[3];
const WAIT = +(process.argv[4] || 16000);
function getJson(p) {
  return new Promise((r, j) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, x => { let d = ''; x.on('data', c => d += c); x.on('end', () => { try { r(JSON.parse(d)) } catch (e) { r(null) } }); }).on('error', j); });
}
(async () => {
  const l = await getJson('/json/list');
  const pages = (l || []).filter(x => x.type === 'page');
  const t = pages.find(x => /tv_ui\.html/.test(x.url || '')) || pages[0];
  const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 80 * 1024 * 1024 });
  let id = 0; const p = new Map();
  ws.on('message', (ev) => { let m; try { m = JSON.parse(ev.data) } catch (e) { return } if (m.id && p.has(m.id)) { const q = p.get(m.id); p.delete(m.id); m.error ? q.rej(new Error(m.error.message)) : q.res(m.result); } });
  const send = (method, params) => new Promise((res, rej) => { const mid = ++id; p.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params: params || {} })); });
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
  await send('Runtime.enable', {});
  try { await send('Page.bringToFront', {}); } catch (e) {}
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); if (r && r.exceptionDetails) return { err: r.exceptionDetails.text }; return r && r.result ? r.result.value : undefined; };
  const names = await ev('CH.map(function(c){return c[0]})');
  const i = names.indexOf(NAME);
  if (i < 0) { console.log('找不到 ' + NAME); process.exit(2); }
  await ev('play(' + i + ')');
  await new Promise(r => setTimeout(r, WAIT));
  const info = await ev('(function(){var v=document.querySelector("video");return {w:v.videoWidth,h:v.videoHeight,ct:+v.currentTime.toFixed(1),paused:v.paused,tr:!!S.trMode,src:(CH[S.cur]||[])[5]}})()');
  console.log(NAME, JSON.stringify(info));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
  console.log('已保存 ' + OUT + ' ' + fs.statSync(OUT).size + ' 字节');
  ws.close();
})();
