const PORT = +(process.argv[2] || 9222);
const fs = require('fs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const page = list.find(t => t.type === 'page' && /tv_ui/.test(t.url)) || list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  await new Promise(r => ws.onopen = r);
  const cmd = (method, params) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const ev = expr => cmd('Runtime.evaluate', { expression: expr, returnByValue: true });

  await ev("(function(){var q=document.getElementById('q');q.value='济南';q.dispatchEvent(new Event('input'));document.activeElement.blur();})()");
  await sleep(900);
  const shot = await cmd('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('E:\\Home PC\\NetworkTV\\tools\\_ui_search.png', Buffer.from(shot.result.data, 'base64'));
  console.log('saved', fs.statSync('E:\\Home PC\\NetworkTV\\tools\\_ui_search.png').size, 'bytes');
  ws.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });