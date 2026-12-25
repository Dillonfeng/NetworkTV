// 在主页面里临时插入一个 webview 访问指定 URL（和播放频道同一机制），读 guest 状态并截图
// node tools/_cdp_wv_open.js <url> [秒] [端口]
const URL_ = process.argv[2];
const WAIT = +(process.argv[3] || 22);
const PORT = +(process.argv[4] || 9222);
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function conn(url) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url);
    let id = 0; const pending = new Map();
    ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.j(new Error(m.error.message)) : p.r(m.result); }
    });
    ws.addEventListener('open', () => res({
      send: (method, params) => new Promise((r, j) => { const mid = ++id; pending.set(mid, { r, j }); ws.send(JSON.stringify({ id: mid, method, params: params || {} })); }),
      ev: async (expr) => {
        const r = await new Promise((r, j) => { const mid = ++id; pending.set(mid, { r, j }); ws.send(JSON.stringify({ id: mid, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } })); });
        if (r && r.exceptionDetails) return 'EVAL-ERR ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || '').slice(0, 200);
        return r && r.result ? r.result.value : undefined;
      }
    }));
    ws.addEventListener('error', rej);
  });
}
(async () => {
  let tabs;
  for (let i = 0; i < 30; i++) { try { tabs = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json(); break; } catch (e) { await sleep(500); } }
  const main = tabs.find((t) => t.type === 'page' && /tv_ui/.test(t.url));
  const c = await conn(main.webSocketDebuggerUrl);
  console.log('[inject]', URL_);
  await c.ev("(function(){var w=document.getElementById('dbgv');if(w)w.remove();w=document.createElement('webview');w.id='dbgv';w.setAttribute('src'," + JSON.stringify(URL_) + ");w.style.cssText='position:fixed;left:0;top:0;width:900px;height:560px;z-index:99999;background:#000;opacity:0.01';document.body.appendChild(w);return 1})()");
  await sleep(WAIT * 1000);
  const tabs2 = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const host = new URL(URL_).hostname;
  const g = tabs2.find((t) => (t.url || '').indexOf(host) >= 0);
  if (!g) { console.log('!! guest target not found; targets:', tabs2.map((t) => (t.url || '').slice(0, 60))); process.exit(3); }
  const gc = await conn(g.webSocketDebuggerUrl);
  const info = await gc.ev("(function(){var v=document.querySelector('video');var fr=[];try{for(var i=0;i<window.frames.length;i++)fr.push(String(window.frames[i].location.href).slice(0,90))}catch(e){}var perf=performance.getEntriesByType('resource').map(function(e){return e.name}).filter(function(n){return /m3u8|flv|video\\/player|getcontrol/i.test(n)}).slice(0,12);return JSON.stringify({href:location.href.slice(0,90),v:v?{w:v.videoWidth,h:v.videoHeight,t:+v.currentTime.toFixed(1),rs:v.readyState,src:(v.currentSrc||'').slice(0,170)}:null,frames:fr,perf:perf,txt:(document.body?document.body.innerText:'').replace(/\\s+/g,' ').slice(0,200)})})()");
  console.log('[guest]', info);
  try { const s = await gc.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync('tools/_cdp_wv.png', Buffer.from(s.data, 'base64')); console.log('[shot] tools/_cdp_wv.png'); } catch (e) { console.log('[shot err]', String(e).slice(0, 100)); }
  await c.ev("(function(){var w=document.getElementById('dbgv');if(w)w.remove();return 1})()");
  process.exit(0);
})().catch((e) => { console.log('ERR', e && e.message); process.exit(1); });
