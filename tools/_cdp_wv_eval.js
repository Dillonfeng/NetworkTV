// 临时 webview 打开 URL → 执行指定 JS 文件 → 打印结果（复用主窗口的会话/网络环境）
// node tools/_cdp_wv_eval.js <url> <jsfile> [秒] [端口]
const URL_ = process.argv[2];
const JSF = process.argv[3];
const WAIT = +(process.argv[4] || 20);
const PORT = +(process.argv[5] || 9222);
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
        const r = await new Promise((r2, j2) => { const mid = ++id; pending.set(mid, { r: r2, j: j2 }); ws.send(JSON.stringify({ id: mid, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } })); });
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
  await c.ev("(function(){var w=document.getElementById('dbgv');if(w)w.remove();w=document.createElement('webview');w.id='dbgv';w.setAttribute('src'," + JSON.stringify(URL_) + ");w.style.cssText='position:fixed;left:0;top:0;width:1000px;height:600px;z-index:99999;background:#000;opacity:0.01';document.body.appendChild(w);return 1})()");
  await sleep(WAIT * 1000);
  const tabs2 = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
  const host = new URL(URL_).hostname;
  const g = tabs2.find((t) => (t.url || '').indexOf(host) >= 0);
  if (!g) { console.log('!! 没有 guest target'); process.exit(3); }
  const gc = await conn(g.webSocketDebuggerUrl);
  const code = fs.readFileSync(JSF, 'utf8');
  console.log('[result]', await gc.ev(code));
  try { const s = await gc.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync('tools/_cdp_wv2.png', Buffer.from(s.data, 'base64')); console.log('[shot] tools/_cdp_wv2.png'); } catch (e) {}
  await c.ev("(function(){var w=document.getElementById('dbgv');if(w)w.remove();return 1})()");
  process.exit(0);
})().catch((e) => { console.log('ERR', e && e.message); process.exit(1); });
