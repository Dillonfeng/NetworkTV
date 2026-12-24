// 在运行中的应用里新开一个标签页访问任意 URL，等 N 秒后读播放器状态与网络请求
// node tools/_cdp_tab.js <url> [秒] [端口]
const URL_ = process.argv[2];
const WAIT = +(process.argv[3] || 20);
const PORT = +(process.argv[4] || 9222);
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const res = await fetch('http://127.0.0.1:' + PORT + '/json/new?' + encodeURIComponent(URL_), { method: 'PUT' });
  const t = await res.json();
  console.log('[new tab]', t.id, t.url.slice(0, 80));
  await sleep(WAIT * 1000);
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.j(new Error(m.error.message)) : p.r(m.result); }
  });
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
  const send = (method, params) => new Promise((r, j) => { const mid = ++id; pending.set(mid, { r, j }); ws.send(JSON.stringify({ id: mid, method, params: params || {} })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r && r.exceptionDetails) return 'ERR ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || '').slice(0, 200);
    return r && r.result ? r.result.value : undefined;
  };
  const info = await ev("(function(){var v=document.querySelector('video');var fr=[];try{for(var i=0;i<window.frames.length;i++)fr.push(String(window.frames[i].location.href).slice(0,90))}catch(e){fr.push('x')}var perf=performance.getEntriesByType('resource').map(function(e){return e.name}).filter(function(n){return /m3u8|\\.flv|video\\/player|getcontrol/.test(n)}).slice(0,15);return JSON.stringify({href:location.href.slice(0,90),v:v?{w:v.videoWidth,h:v.videoHeight,t:+v.currentTime.toFixed(1),rs:v.readyState,src:(v.currentSrc||'').slice(0,160)}:null,frames:fr,perf:perf,txt:(document.body?document.body.innerText:'').replace(/\\s+/g,' ').slice(0,220)})})()");
  console.log('[page]', info);
  try {
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    const out = 'tools/_cdp_tab.png';
    fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
    console.log('[shot]', out);
  } catch (e) { console.log('[shot err]', String(e).slice(0, 120)); }
  process.exit(0);
})().catch((e) => { console.log('ERR', e && e.message); process.exit(1); });
