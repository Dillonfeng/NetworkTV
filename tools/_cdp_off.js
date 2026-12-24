// 在运行中的应用里打开指定频道，验证 webview 官方页真的出画面并截图
// node tools/_cdp_off.js "CCTV-4K" [等待秒] [端口]
const NAME = process.argv[2] || 'CCTV-16';
const WAIT = +(process.argv[3] || 14);
const PORT = +(process.argv[4] || 9222);
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function list() {
  for (let i = 0; i < 30; i++) {
    try { return await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json(); } catch (e) {}
    await sleep(500);
  }
  throw new Error('CDP 不可用');
}
function conn(url) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(url);
    let id = 0; const pending = new Map();
    ws.addEventListener('open', () => res({
      ws,
      send: (method, params) => new Promise((r2, j2) => { const mid = ++id; pending.set(mid, { r2, j2 }); ws.send(JSON.stringify({ id: mid, method, params: params || {} })); }),
      eval: async (expr) => {
        const r = await new Promise((r2, j2) => { const mid = ++id; pending.set(mid, { r2, j2 }); ws.send(JSON.stringify({ id: mid, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true, awaitPromise: true } })); });
        if (r && r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || 'eval error');
        return r && r.result ? r.result.value : undefined;
      }
    }));
    ws.addEventListener('error', rej);
    ws.addEventListener('message', (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.j2(new Error(m.error.message)) : p.r2(m.result); }
    });
  });
}

(async () => {
  const tabs = await list();
  const main = tabs.find((t) => t.type === 'page' && /tv_ui/.test(t.url)) || tabs.find((t) => t.type === 'page');
  const c = await conn(main.webSocketDebuggerUrl);
  const names = await c.eval('CH.map(function(x){return x[0]})');
  const i = names.indexOf(NAME);
  if (i < 0) { console.log('找不到频道 ' + NAME); process.exit(2); }
  console.log('[open] ' + NAME + ' #' + i);
  await c.eval('play(' + i + ')');
  await sleep(WAIT * 1000);
  const st = await c.eval('(function(){var w=document.getElementById("offv");return JSON.stringify({offMode:S.offMode,offHost:S.offHost,offFail:S.offFail,url:w?w.getURL():"",vis:w?getComputedStyle(w).opacity:""})})()');
  console.log('[main]', st);
  const tabs2 = await list();
  let host = '';
  try { host = new URL(JSON.parse(st).url).hostname; } catch (e) {}
  const ys = tabs2.find((t) => host && (t.url || '').indexOf(host) >= 0) || tabs2.find((t) => /yangshipin\.cn/.test(t.url || ''));
  if (!ys) { console.log('!! 没有官方页的 guest target'); process.exit(3); }
  const g = await conn(ys.webSocketDebuggerUrl);
  const gi = await g.eval('(function(){var v=document.querySelector("video");var r=v?v.getBoundingClientRect():null;return JSON.stringify({href:location.href.slice(0,80),w:v?v.videoWidth:0,h:v?v.videoHeight:0,t:v?+v.currentTime.toFixed(2):-1,rs:v?v.readyState:-1,rect:r?[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]:null,vp:[innerWidth,innerHeight]})})()');
  console.log('[guest]', gi);
  const shot = await g.send('Page.captureScreenshot', { format: 'png' });
  const out = 'tools/_cdp_off_' + NAME.replace(/[^\w-]/g, '') + '.png';
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('[shot]', out);
  process.exit(0);
})().catch((e) => { console.log('ERR ' + e.message); process.exit(1); });
